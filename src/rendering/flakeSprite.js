// SPDX-License-Identifier: GPL-2.0-or-later
// SnowScape — Copyright (C) 2026 Pushkar1510
// Builds the snowflake sprite: a soft white disc with a faint halo, as premultiplied
// RGBA bytes. Pure JS (no GNOME imports) so it can be unit-tested; called once per layer.

export const SPRITE_SIZE = 32;   // texture is SPRITE_SIZE × SPRITE_SIZE pixels
export const SPRITE_SCALE = 1.6; // drawn half-size = flake radius × SPRITE_SCALE

/** @returns {Uint8Array} SPRITE_SIZE² × 4 premultiplied RGBA bytes */
export function buildFlakeSprite(size = SPRITE_SIZE, scale = SPRITE_SCALE) {
    const data = new Uint8Array(size * size * 4);
    const c = size / 2;
    const core = c / scale; // texels covered by the flake radius itself
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const d = Math.hypot(px + 0.5 - c, py + 0.5 - c);
            let a;
            if (d <= core - 1)
                a = 1;
            else if (d <= core + 1)
                a = 1 - 0.75 * (d - (core - 1)) / 2;   // anti-aliased edge down to 0.25
            else
                a = 0.25 * Math.max(0, 1 - (d - core - 1) / (c - core - 1)) ** 2; // halo
            const v = Math.round(255 * a);
            const o = (py * size + px) * 4;
            data[o] = data[o + 1] = data[o + 2] = data[o + 3] = v; // white, premultiplied
        }
    }
    return data;
}
