// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Composition root: wires settings, monitors, windows, simulation worlds, layers and the
// frame clock. Created in Extension.enable(), destroyed in Extension.disable().

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {QualityGovernor} from './core/QualityGovernor.js';
import {SurfaceSet} from './core/SurfaceSet.js';
import {WindowSnow} from './core/WindowSnow.js';
import {World, PARAMS} from './core/World.js';
import {MonitorTracker} from './desktop/MonitorTracker.js';
import {PowerMonitor} from './desktop/PowerMonitor.js';
import {WindowTracker} from './desktop/WindowTracker.js';
import {BankLayer} from './rendering/BankLayer.js';
import {FrameClock} from './rendering/FrameClock.js';
import {SnowLayer} from './rendering/SnowLayer.js';
import {Settings} from './settings/Settings.js';
import {Disposer} from './utils/Disposer.js';

const CAPACITY_PER_MONITOR = 600;
// Typical rounded top corners of GTK3/GTK4/libadwaita windows (px); snow drapes over them.
const WINDOW_CORNER_RADIUS = 10;
const BATTERY_SAVER_SCALE = 0.4; // particle budget fraction in battery saver
const BATTERY_SAVER_FPS = 30;

export class SnowController {
    /** @param {Gio.Settings} gsettings */
    constructor(gsettings) {
        this._disposer = new Disposer();
        this._layers = [];
        this._windowBanks = new Map(); // surface id → BankLayer
        this._windowBankList = [];     // same banks, dense array for the frame loop
        this._frame = 0;
        this._fullscreen = new Set(); // monitor indices with a fullscreen window (when pausing)
        this._onBattery = false;
        this._governor = new QualityGovernor();

        this._settings = new Settings(gsettings, name => this._onSettingChanged(name));
        this._disposer.add(() => this._settings.destroy());

        this._surfaces = new SurfaceSet({
            columnWidth: PARAMS.columnWidth,
            maxDepth: this._settings.values.windowSnowDepth,
        });

        this._windowSnow = new WindowSnow(this._surfaces, (gx, gy) => this._worldAt(gx, gy));

        // Non-reactive container directly above the window group: over application
        // windows, below popup menus, the top panel, the overview and the lock shield.
        // Children (bottom→top): per-monitor flakes + floor banks, then window banks.
        this._container = new Clutter.Actor({name: 'snowscape-layer', reactive: false});
        Main.layoutManager.uiGroup.insert_child_above(this._container, global.window_group);
        this._disposer.add(() => this._container.destroy());
        this._windowBankGroup = new Clutter.Actor({name: 'snowscape-window-banks', reactive: false});
        this._container.add_child(this._windowBankGroup);

        this._disposer.add(() => this._destroyLayers());
        this._disposer.add(() => this._destroyWindowBanks());

        this._clock = new FrameClock(this._container, dt => this._onFrame(dt), {
            log: msg => this._debug(`${msg}, ${this._paintStats()}, ${this._bankStats()}, ` +
                `quality ${Math.round(this._governor.scale * 100)}%${this._saverActive() ? ' (battery saver)' : ''}, ` +
                `windows ${this._windows.trackedCount} tracked / ${this._surfaces.list.length} with snow / ` +
                `${this._surfaces.dormantCount} dormant, released ${Math.round(this._windowSnow.released)} px²`),
        });
        this._disposer.add(() => this._clock.destroy());

        this._monitors = new MonitorTracker(() => this._rebuildLayers());
        this._disposer.add(() => this._monitors.destroy());

        this._windows = new WindowTracker(null);
        this._disposer.add(() => this._windows.destroy());

        this._power = new PowerMonitor(onBattery => {
            this._onBattery = onBattery;
            this._applyQuality();
            this._debug(`on battery: ${onBattery}`);
        });
        this._disposer.add(() => this._power.destroy());

        this._disposer.connect(global.display, 'workareas-changed', () => this._updateFloors());
        this._disposer.connect(global.display, 'in-fullscreen-changed', () => this._updateFullscreen());
        this._disposer.connect(Main.overview, 'showing', () => this._updatePaused(true));
        this._disposer.connect(Main.overview, 'hidden', () => this._updatePaused(false));

        this._rebuildLayers();
        this._updatePaused();
    }

    /** Remove all falling and settled snow (panel "Clear Snow" action). */
    clearSnow() {
        for (const {world} of this._layers) {
            world.clear();
            world.clearSnow();
        }
        this._surfaces.clearSnow();
    }

    _rebuildLayers() {
        this._destroyLayers();
        for (const monitor of this._monitors.monitors) {
            const world = new World({
                width: monitor.width,
                height: monitor.height,
                capacity: CAPACITY_PER_MONITOR,
                seed: (Date.now() + monitor.index * 7919) >>> 0,
            });
            world.setOrigin(monitor.x, monitor.y);
            world.surfaces = this._surfaces;
            const layer = new SnowLayer(world, monitor);
            layer.monitor = monitor;
            layer.bank = new BankLayer({heightmap: world.floor}, {lumpiness: 0.15, seed: monitor.index + 1});
            // Keep window banks topmost: insert monitor layers below that group.
            this._container.insert_child_below(layer.actor, this._windowBankGroup);
            this._container.insert_child_below(layer.bank.actor, this._windowBankGroup);
            this._layers.push(layer);
        }
        this._applySettings();
        this._updateFloors();
        this._updateFullscreen();
    }

    _saverActive() {
        const mode = this._settings.values.batterySaver;
        return mode === 'on' || (mode === 'auto' && this._onBattery);
    }

    // Particle budget and FPS cap from battery saver and adaptive quality.
    _applyQuality() {
        const v = this._settings.values;
        const saver = this._saverActive();
        const scale = (v.adaptiveQuality ? this._governor.scale : 1) * (saver ? BATTERY_SAVER_SCALE : 1);
        for (const {world} of this._layers)
            world.setLimit(Math.round(world.particles.capacity * scale));
        this._clock.setMaxFps(saver ? Math.min(BATTERY_SAVER_FPS, v.maxFps) : v.maxFps);
    }

    _monitorIndexAt(gx, gy) {
        for (const {monitor: m} of this._layers) {
            if (gx >= m.x && gx < m.x + m.width && gy >= m.y && gy < m.y + m.height)
                return m.index;
        }
        return -1;
    }

    // Hide and pause snow on monitors showing a fullscreen window (videos, games, slides).
    _updateFullscreen() {
        this._fullscreen.clear();
        if (this._settings.values.pauseOnFullscreen) {
            for (const {monitor: m} of this._layers) {
                if (global.display.get_monitor_in_fullscreen(m.index))
                    this._fullscreen.add(m.index);
            }
        }
        for (const layer of this._layers) {
            layer.hiddenFs = this._fullscreen.has(layer.monitor.index);
            layer.actor.visible = !layer.hiddenFs;
            layer.bank.setSuppressed(layer.hiddenFs);
        }
        this._windows.dirty = true; // re-sync window banks' visibility
        this._updatePaused(this._overviewVisible);
    }

    // Floor = bottom of the monitor's work area, so snow rests on top of a bottom dock/panel.
    _updateFloors() {
        for (const layer of this._layers) {
            const m = layer.monitor;
            const wa = Main.layoutManager.getWorkAreaForMonitor(m.index);
            layer.world.setFloorY(wa.y + wa.height - m.y);
            layer.bank.setBaseline(m.x, m.y + layer.world.floorY, m.width);
        }
    }

    _destroyLayers() {
        for (const layer of this._layers) {
            layer.bank.destroy();
            layer.destroy();
        }
        this._layers.length = 0;
    }

    // World whose monitor contains a global point (nearest monitor if none does).
    _worldAt(gx, gy) {
        let best = null, bestD = Infinity;
        for (const layer of this._layers) {
            const m = layer.monitor;
            const dx = gx < m.x ? m.x - gx : gx >= m.x + m.width ? gx - m.x - m.width + 1 : 0;
            const dy = gy < m.y ? m.y - gy : gy >= m.y + m.height ? gy - m.y - m.height + 1 : 0;
            const d = dx + dy;
            if (d < bestD) {
                bestD = d;
                best = layer.world;
            }
        }
        return best;
    }

    // Apply the latest window snapshot: create/move/destroy per-window banks, and drop the
    // snow of windows that were closed, minimized or maximized.
    _syncWindows() {
        const removed = this._surfaces.sync(this._windows.snapshot());
        this._windowSnow.releaseRemoved(removed);
        // Remove banks of surfaces that are no longer live (released, or dormant on another
        // workspace; dormant ones get a fresh bank when their window comes back).
        const live = new Set(this._surfaces.list.map(sf => sf.id));
        for (const [id, bank] of this._windowBanks) {
            if (!live.has(id)) {
                bank.destroy();
                this._windowBanks.delete(id);
            }
        }
        const enabled = this._settings.values.windowAccumulation;
        for (const s of this._surfaces.list) {
            let bank = this._windowBanks.get(s.id);
            if (!bank) {
                bank = new BankLayer(s, {lumpiness: 0.4, seed: s.id, cornerRadius: WINDOW_CORNER_RADIUS});
                this._windowBankGroup.add_child(bank.actor);
                this._windowBanks.set(s.id, bank);
            }
            bank.setBaseline(s.x, s.y, s.width);
            bank.enabled = enabled;
            bank.setSuppressed(this._fullscreen.has(this._monitorIndexAt(s.x + s.width / 2, s.y)));
        }
        this._windowBankList = [...this._windowBanks.values()];
    }

    _destroyWindowBanks() {
        for (const bank of this._windowBanks.values())
            bank.destroy();
        this._windowBanks.clear();
        this._windowBankList = [];
        this._surfaces.clear();
    }

    _applySettings(name = null) {
        const v = this._settings.values;
        for (const {world} of this._layers) {
            world.intensity = v.intensity;
            world.speed = v.fallSpeed;
            world.wind.strength = v.windStrength;
            world.setFloorEnabled(v.floorAccumulation);
            if (world.floor.maxDepth !== v.maxSnowDepth)
                world.floor.setMaxDepth(v.maxSnowDepth);
        }
        if (name === 'maxSnowDepth')
            this._updateFloors();

        this._surfaces.enabled = v.windowAccumulation;
        if (!v.windowAccumulation)
            this._surfaces.clearSnow();
        if (this._surfaces.maxDepth !== v.windowSnowDepth)
            this._surfaces.setMaxDepth(v.windowSnowDepth);
        if (name === 'windowAccumulation' || name === 'windowSnowDepth')
            this._windows.dirty = true; // re-sync banks (enabled state, strip height)
        if (name === 'pauseOnFullscreen')
            this._updateFullscreen();
        if (name === 'adaptiveQuality' && !v.adaptiveQuality)
            this._governor.reset();

        this._applyQuality();
    }

    _onSettingChanged(name) {
        if (name === 'snowfallEnabled')
            this._updatePaused(this._overviewVisible);
        else if (name !== 'debugLogging')
            this._applySettings(name);
        this._debug(`setting changed: ${name}`);
    }

    // Paused while the overview is open or snowfall is switched off (settled snow is kept).
    _updatePaused(overviewVisible = Main.overview.visible) {
        this._overviewVisible = overviewVisible;
        const allFullscreen = this._layers.length > 0 && this._fullscreen.size >= this._layers.length;
        const paused = overviewVisible || !this._settings.values.snowfallEnabled || allFullscreen;
        this._container.visible = !paused;
        if (paused)
            this._clock.stop();
        else
            this._clock.start();
    }

    _onFrame(dt) {
        const start = GLib.get_monotonic_time();
        if (this._windows.dirty)
            this._syncWindows();
        this._windowSnow.update(dt); // shake-shedding and edge spill (before worlds step)

        const layers = this._layers;
        let flakePaint = 0; // µs spent painting flakes since the previous frame
        for (let i = 0; i < layers.length; i++) {
            const layer = layers[i];
            flakePaint += layer.takeFramePaint();
            if (layer.hiddenFs)
                continue; // fullscreen monitor: paused
            layer.world.advance(dt);
            layer.queueRedraw();
            layer.bank.update(dt);
        }
        if (++this._frame % PARAMS.relaxEvery === 0)
            this._surfaces.relax(PARAMS.slopeMax, PARAMS.relaxRate);
        const banks = this._windowBankList;
        for (let i = 0; i < banks.length; i++)
            banks[i].update(dt);

        if (this._settings.values.adaptiveQuality) {
            const costMs = (GLib.get_monotonic_time() - start + flakePaint) / 1000;
            if (this._governor.sample(costMs, dt)) {
                this._applyQuality();
                this._debug(`adaptive quality → ${Math.round(this._governor.scale * 100)}%`);
            }
        }
    }

    _paintStats() {
        let cost = 0, paints = 0;
        for (const layer of this._layers) {
            const [c, n] = layer.takePaintStats();
            cost += c;
            paints += n;
        }
        return paints > 0 ? `paint avg ${(cost / paints / 1000).toFixed(3)} ms per layer` : 'no paints';
    }

    _bankStats() {
        let cost = 0, n = 0;
        const all = [...this._layers.map(l => l.bank), ...this._windowBankList];
        for (const bank of all) {
            const [c, k] = bank.takePaintStats();
            cost += c;
            n += k;
        }
        return n > 0 ? `banks ${n} repaints avg ${(cost / n / 1000).toFixed(2)} ms` : 'banks idle';
    }

    _debug(msg) {
        if (this._settings?.values.debugLogging)
            console.debug(`[SnowScape] ${msg}`);
    }

    destroy() {
        const errors = this._disposer.dispose();
        for (const e of errors)
            console.error('[SnowScape] error during cleanup', e);
        this._layers = null;
        this._windowBanks = null;
        this._windowBankList = null;
        this._surfaces = null;
        this._windowSnow = null;
        this._container = null;
        this._windowBankGroup = null;
        this._clock = null;
        this._monitors = null;
        this._windows = null;
        this._power = null;
        this._governor = null;
        this._settings = null;
    }
}
