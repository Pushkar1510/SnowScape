// Composition root: wires settings, monitors, simulation worlds, layers and the frame clock.
// Created in Extension.enable(), destroyed in Extension.disable().

import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {World} from './core/World.js';
import {MonitorTracker} from './desktop/MonitorTracker.js';
import {BankLayer} from './rendering/BankLayer.js';
import {FrameClock} from './rendering/FrameClock.js';
import {SnowLayer} from './rendering/SnowLayer.js';
import {Settings} from './settings/Settings.js';
import {Disposer} from './utils/Disposer.js';

const CAPACITY_PER_MONITOR = 600;

export class SnowController {
    /** @param {Gio.Settings} gsettings */
    constructor(gsettings) {
        this._disposer = new Disposer();
        this._layers = [];

        this._settings = new Settings(gsettings, name => this._onSettingChanged(name));
        this._disposer.add(() => this._settings.destroy());

        // Non-reactive container directly above the window group: over application
        // windows, below popup menus, the top panel, the overview and the lock shield.
        this._container = new Clutter.Actor({name: 'snowscape-layer', reactive: false});
        const uiGroup = Main.layoutManager.uiGroup;
        uiGroup.insert_child_above(this._container, global.window_group);
        this._disposer.add(() => this._container.destroy());

        this._disposer.add(() => this._destroyLayers());

        this._clock = new FrameClock(this._container, dt => this._onFrame(dt), {
            log: msg => this._debug(`${msg}, ${this._paintStats()}`),
        });
        this._disposer.add(() => this._clock.destroy());

        this._monitors = new MonitorTracker(() => this._rebuildLayers());
        this._disposer.add(() => this._monitors.destroy());

        this._disposer.connect(global.display, 'workareas-changed', () => this._updateFloors());

        this._disposer.connect(Main.overview, 'showing', () => this._setPaused(true));
        this._disposer.connect(Main.overview, 'hidden', () => this._setPaused(false));

        this._rebuildLayers();
        this._applySettings();
        this._setPaused(Main.overview.visible);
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
            const layer = new SnowLayer(world, monitor);
            layer.monitor = monitor;
            layer.bank = new BankLayer(world);
            this._container.add_child(layer.actor);
            this._container.add_child(layer.bank.actor); // banks above falling flakes
            this._layers.push(layer);
        }
        this._applySettings();
        this._updateFloors();
    }

    // Floor = bottom of the monitor's work area, so snow rests on top of a bottom dock/panel.
    _updateFloors() {
        for (const layer of this._layers) {
            const m = layer.monitor;
            const wa = Main.layoutManager.getWorkAreaForMonitor(m.index);
            layer.world.setFloorY(wa.y + wa.height - m.y);
            layer.bank.setGeometry(m);
        }
    }

    _destroyLayers() {
        for (const layer of this._layers) {
            layer.bank.destroy();
            layer.destroy();
        }
        this._layers.length = 0;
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
        this._clock.setMaxFps(v.maxFps);
    }

    _onSettingChanged(name) {
        if (name !== 'debugLogging')
            this._applySettings(name);
        this._debug(`setting changed: ${name}`);
    }

    _setPaused(paused) {
        this._container.visible = !paused;
        if (paused)
            this._clock.stop();
        else
            this._clock.start();
    }

    _onFrame(dt) {
        const layers = this._layers;
        for (let i = 0; i < layers.length; i++) {
            layers[i].world.advance(dt);
            layers[i].queueRedraw();
            layers[i].bank.update(dt);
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

    _debug(msg) {
        if (this._settings?.values.debugLogging)
            console.debug(`[SnowScape] ${msg}`);
    }

    destroy() {
        const errors = this._disposer.dispose();
        for (const e of errors)
            console.error('[SnowScape] error during cleanup', e);
        this._layers = null;
        this._container = null;
        this._clock = null;
        this._monitors = null;
        this._settings = null;
    }
}
