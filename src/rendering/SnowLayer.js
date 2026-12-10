// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// One non-reactive actor per monitor that paints a World's flakes as textured quads
// through Cogl, on the GPU. A single soft flake sprite texture is built once; each frame
// only issues one draw_rectangle() per flake (no full-surface CPU rasterisation or upload).
//
// Note: Clutter.PaintNode.add_texture_rectangles() is deliberately NOT used. Its GI
// annotation ties the array length to n_rects (which counts rectangles of 8 floats), so
// calling it from GJS would make C read past the end of the buffer.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import {buildFlakeSprite, SPRITE_SIZE, SPRITE_SCALE} from './flakeSprite.js';

// [upper radius bound, alpha]: small flakes are fainter, a cheap depth cue
const BANDS = [[1.6, 0.55], [2.6, 0.78], [Infinity, 0.93]];

const SnowActor = GObject.registerClass(
class SnowActor extends Clutter.Actor {
    _init(layer) {
        super._init({reactive: false});
        this._layer = layer;
        this._pipelines = null; // created lazily from the paint context's Cogl context
    }

    vfunc_get_paint_volume(volume) {
        return volume.set_from_allocation(this);
    }

    _ensurePipelines(ctx) {
        if (this._pipelines)
            return true;
        const pixels = buildFlakeSprite();
        const texture = Cogl.Texture2D.new_from_data(ctx, SPRITE_SIZE, SPRITE_SIZE,
            Cogl.PixelFormat.RGBA_8888_PRE, SPRITE_SIZE * 4, pixels);
        if (!texture)
            return false;
        this._pipelines = BANDS.map(([, alpha]) => {
            const pipeline = Cogl.Pipeline.new(ctx);
            pipeline.set_layer_texture(0, texture);
            pipeline.set_layer_filters(0, Cogl.PipelineFilter.LINEAR, Cogl.PipelineFilter.LINEAR);
            const color = new Cogl.Color();
            color.init_from_4f(alpha, alpha, alpha, alpha); // premultiplied tint
            pipeline.set_color(color);
            return pipeline;
        });
        return true;
    }

    vfunc_paint(paintContext) {
        const layer = this._layer;
        if (!layer?.world)
            return;
        const start = GLib.get_monotonic_time();
        const framebuffer = paintContext.get_framebuffer();
        if (!this._ensurePipelines(framebuffer.get_context()))
            return;

        const {x, y, radius, count} = layer.world.particles;
        let lower = 0;
        for (let b = 0; b < BANDS.length; b++) {
            const upper = BANDS[b][0];
            const pipeline = this._pipelines[b];
            for (let i = 0; i < count; i++) {
                const r = radius[i];
                if (r < lower || r >= upper)
                    continue;
                const h = r * SPRITE_SCALE; // sprite includes a soft halo around the core
                framebuffer.draw_rectangle(pipeline, x[i] - h, y[i] - h, x[i] + h, y[i] + h);
            }
            lower = upper;
        }
        const cost = GLib.get_monotonic_time() - start;
        layer.paintCost += cost;
        layer.paintCount++;
        layer.framePaint += cost;
    }

    vfunc_destroy() {
        this._pipelines = null;
        this._layer = null;
        super.vfunc_destroy();
    }
});

export class SnowLayer {
    constructor(world, monitor) {
        this.world = world;
        this.paintCost = 0;  // µs accumulated since last takePaintStats()
        this.paintCount = 0;
        this.framePaint = 0; // µs since the controller last read it (adaptive quality)
        this.hiddenFs = false;
        this.actor = new SnowActor(this);
        this.setGeometry(monitor);
    }

    setGeometry({x, y, width, height}) {
        this.actor.set_position(x, y);
        this.actor.set_size(width, height);
        this.world.resize(width, height);
    }

    queueRedraw() {
        this.actor.queue_redraw();
    }

    takeFramePaint() {
        const v = this.framePaint;
        this.framePaint = 0;
        return v;
    }

    /** @returns {[number, number]} [total paint µs, paints] since the previous call */
    takePaintStats() {
        const stats = [this.paintCost, this.paintCount];
        this.paintCost = 0;
        this.paintCount = 0;
        return stats;
    }

    destroy() {
        if (!this.actor)
            return;
        this.actor.destroy();
        this.actor = null;
        this.world = null;
    }
}
