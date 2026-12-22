import Phaser from 'phaser';
import { CharacterAppearance } from '../types';

function hexToNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

function darken(hex: string, factor = 0.78): number {
  const n = hexToNum(hex);
  const r = Math.max(0, Math.min(255, Math.floor(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.floor(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.floor((n & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

export interface CharacterVisualOptions {
  isPlayer?: boolean;
  isClerk?: boolean;
  label?: string;
}

/**
 * Stylized 2.5D illustrated isometric human sprite rendered via Phaser Graphics.
 * Distinct silhouettes, hairstyles, Indian college attire, backpacks, folders, and shadows.
 */
export class CharacterSprite extends Phaser.GameObjects.Container {
  private bodyGraphics: Phaser.GameObjects.Graphics;
  private fxGraphics: Phaser.GameObjects.Graphics;
  private appearance: CharacterAppearance;
  private isPlayer: boolean;
  private isClerk: boolean;
  private phaseOffset: number;
  private labelText?: Phaser.GameObjects.Text;
  private walkAmount = 0;
  private impatience = 0; // 0..1

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    appearance: CharacterAppearance,
    options?: CharacterVisualOptions
  ) {
    super(scene, x, y);
    this.appearance = appearance;
    this.isPlayer = options?.isPlayer ?? false;
    this.isClerk = options?.isClerk ?? false;
    this.phaseOffset = Math.random() * Math.PI * 2;

    this.fxGraphics = scene.add.graphics();
    this.bodyGraphics = scene.add.graphics();
    this.add([this.fxGraphics, this.bodyGraphics]);

    if (options?.label) {
      this.labelText = scene.add
        .text(0, -68, options.label, {
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: this.isPlayer ? '#171C24' : '#F1EEE5',
          backgroundColor: this.isPlayer ? '#C8E66B' : '#171C24',
          padding: { x: 5, y: 2 },
        })
        .setOrigin(0.5, 1);
      this.add(this.labelText);
    }

    this.draw(0);
    scene.add.existing(this);
  }

  setWalkAmount(amount: number): void {
    this.walkAmount = Math.max(0, Math.min(1, amount));
  }

  setImpatience(amount: number): void {
    this.impatience = Math.max(0, Math.min(1, amount));
  }

  setLabel(text: string | null): void {
    if (!this.labelText) return;
    if (!text) {
      this.labelText.setVisible(false);
    } else {
      this.labelText.setText(text).setVisible(true);
    }
  }

  updateAnim(timeMs: number): void {
    const speed = this.walkAmount > 0.1 ? 0.014 : 0.0032 + this.impatience * 0.004;
    this.draw(timeMs * speed + this.phaseOffset);
  }

  private draw(t: number): void {
    const g = this.bodyGraphics;
    const fx = this.fxGraphics;
    const a = this.appearance;
    g.clear();
    fx.clear();

    const breath = Math.sin(t) * (this.walkAmount > 0.1 ? 1.8 : 0.9);
    const stride = this.walkAmount > 0.1 ? Math.sin(t * 1.4) * 5.5 : 0;
    const footTap =
      this.walkAmount < 0.1 && this.impatience > 0.45 ? Math.max(0, Math.sin(t * 3.5)) * 2.2 : 0;

    // Ground contact shadow
    fx.fillStyle(0x171c24, 0.28);
    fx.fillEllipse(0, 2, this.isPlayer ? 28 : 24, this.isPlayer ? 12 : 10);

    // Player Signal Lime selection beacon halo
    if (this.isPlayer) {
      const pulse = 1 + Math.sin(t * 1.2) * 0.06;
      fx.lineStyle(2.5, 0xc8e66b, 0.95);
      fx.strokeEllipse(0, 2, 34 * pulse, 15 * pulse);
      fx.fillStyle(0xc8e66b, 0.14);
      fx.fillEllipse(0, 2, 30 * pulse, 13 * pulse);
    }

    const pantsNum = hexToNum(a.pantsColor);
    const shirtNum = hexToNum(a.shirtColor);
    const shirtDark = darken(a.shirtColor, 0.8);
    const accentNum = hexToNum(a.accentColor);
    const skinNum = hexToNum(a.skinTone);
    const hairNum = hexToNum(a.hairColor);

    if (!this.isClerk) {
      // Legs & shoes
      g.fillStyle(pantsNum, 1);
      g.fillRoundedRect(-7, -18 + stride * 0.4, 5.5, 16 - stride * 0.4, 2);
      g.fillRoundedRect(1.5, -18 - stride * 0.4 - footTap * 0.5, 5.5, 16 + stride * 0.4, 2);

      // Shoes
      g.fillStyle(0x1b1e23, 1);
      g.fillEllipse(-4.2, -1 + stride * 0.4, 7.5, 4);
      g.fillEllipse(4.2, -1 - stride * 0.4 - footTap, 7.5, 4);
    }

    // Optional backpack behind shoulders
    if (a.hasBackpack && !this.isClerk) {
      g.fillStyle(this.isPlayer ? 0x2f3b26 : darken(a.accentColor, 0.72), 1);
      g.fillRoundedRect(-11.5, -36 + breath, 6, 17, 3);
      if (this.isPlayer) {
        g.fillStyle(0xc8e66b, 0.9);
        g.fillRect(-10.5, -32 + breath, 4, 2);
      }
    }

    // Torso
    const torsoTop = this.isClerk ? -38 + breath * 0.5 : -41 + breath;
    const torsoH = a.style === 'kurta' ? 27 : 23;
    g.fillStyle(shirtNum, 1);
    g.fillRoundedRect(-10, torsoTop, 20, torsoH, 5);

    // Subtle shading on right half for 2.5D volume
    g.fillStyle(shirtDark, 0.35);
    g.fillRoundedRect(1, torsoTop + 2, 9, torsoH - 2, 4);

    // Crisp outline
    g.lineStyle(1.4, 0x171c24, 0.7);
    g.strokeRoundedRect(-10, torsoTop, 20, torsoH, 5);

    // Garment detail (collar / dupatta / lanyard / tie)
    if (a.style === 'blazer') {
      g.fillStyle(0xf1eee5, 1);
      g.fillTriangle(-3, torsoTop + 1, 3, torsoTop + 1, 0, torsoTop + 10);
      g.fillStyle(accentNum, 1);
      g.fillRect(-1.5, torsoTop + 6, 3, 9);
    } else if (a.style === 'kurta') {
      g.fillStyle(accentNum, 0.85);
      g.fillRoundedRect(-9.5, torsoTop + 1, 5, torsoH - 4, 2);
    } else if (a.style === 'shirt') {
      g.fillStyle(0xf1eee5, 0.9);
      g.fillRect(-2.5, torsoTop + 1, 5, 3);
      // College ID lanyard
      g.lineStyle(1.2, accentNum, 0.95);
      g.lineBetween(-3, torsoTop + 1, 0, torsoTop + 11);
      g.lineBetween(3, torsoTop + 1, 0, torsoTop + 11);
      g.fillStyle(0xf1eee5, 1);
      g.fillRect(-2, torsoTop + 11, 4, 4.5);
    }

    // Arms
    const armSwing = this.walkAmount > 0.1 ? -stride * 0.65 : 0;
    g.fillStyle(shirtDark, 1);
    g.fillRoundedRect(-12.5, torsoTop + 3 + armSwing * 0.3, 4.5, 14, 2.2);
    g.fillRoundedRect(8, torsoTop + 3 - armSwing * 0.3, 4.5, 14, 2.2);

    // Hands
    g.fillStyle(skinNum, 1);
    g.fillCircle(-10.2, torsoTop + 17 + armSwing * 0.3, 2.6);
    g.fillCircle(10.2, torsoTop + 17 - armSwing * 0.3, 2.6);

    // Optional folder / verification form held in right hand
    if ((a.hasFolder || this.isPlayer) && !this.isClerk) {
      g.fillStyle(this.isPlayer ? 0xf1eee5 : 0xe8ddc2, 1);
      g.lineStyle(1.1, 0x171c24, 0.55);
      g.fillRect(8.5, torsoTop + 11 - armSwing * 0.25, 8.5, 10);
      g.strokeRect(8.5, torsoTop + 11 - armSwing * 0.25, 8.5, 10);
      g.fillStyle(this.isPlayer ? 0xc8e66b : accentNum, 1);
      g.fillRect(9.5, torsoTop + 13 - armSwing * 0.25, 6.5, 2);
    }

    // Neck & Head
    const headY = torsoTop - 9.5;
    g.fillStyle(skinNum, 1);
    g.fillRect(-3, torsoTop - 3, 6, 4);
    g.fillCircle(0, headY, 8.8);
    g.lineStyle(1.3, 0x171c24, 0.65);
    g.strokeCircle(0, headY, 8.8);

    // Hairstyle
    g.fillStyle(hairNum, 1);
    if (a.hairStyle === 'bun') {
      g.fillCircle(0, headY - 9.5, 4.8);
      g.fillEllipse(0, headY - 3.5, 17, 10);
    } else if (a.hairStyle === 'curly') {
      g.fillCircle(-5, headY - 5, 5);
      g.fillCircle(0, headY - 7, 5.5);
      g.fillCircle(5, headY - 5, 5);
    } else if (a.hairStyle === 'bob') {
      g.fillEllipse(0, headY - 2.5, 18.5, 12);
      g.fillRect(-9.2, headY - 2, 3.5, 9);
      g.fillRect(5.7, headY - 2, 3.5, 9);
    } else if (a.hairStyle === 'parted') {
      g.fillEllipse(-1, headY - 4.5, 17.5, 9.5);
      g.fillTriangle(-9, headY - 2, -2, headY - 8, 2, headY - 2);
    } else {
      g.fillEllipse(0, headY - 4.5, 17, 9);
    }

    // Eyes
    g.fillStyle(0x171c24, 0.9);
    g.fillCircle(-3, headY + 1, 1.15);
    g.fillCircle(3, headY + 1, 1.15);

    // Optional spectacles
    if (a.hasGlasses) {
      g.lineStyle(1.1, 0x242c36, 0.95);
      g.strokeRect(-5.8, headY - 1.2, 4.6, 3.6);
      g.strokeRect(1.2, headY - 1.2, 4.6, 3.6);
      g.lineBetween(-1.2, headY + 0.5, 1.2, headY + 0.5);
    }

    // Subtle impatience sweat-drop / stress mark
    if (!this.isClerk && this.impatience > 0.55) {
      const dropY = headY - 5 + Math.sin(t * 2.5) * 1.5;
      fx.fillStyle(this.impatience > 0.8 ? 0xdf725d : 0xe8a84a, 0.92);
      fx.fillCircle(10.5, dropY, 2.6);
      fx.fillTriangle(8.3, dropY - 1, 12.7, dropY - 1, 10.5, dropY - 5.2);
    }

    if (this.labelText) {
      this.labelText.setY(headY - 15);
    }
  }
}
