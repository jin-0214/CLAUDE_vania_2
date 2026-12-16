/**
 * プレイヤーの移動パラメータ。単位はすべて「タイル」と「秒」。
 * 既定値は data/player.json。企画書 2.2 の表と対応する。
 */
export interface PlayerParams {
  /** 歩行の最高速度（タイル/秒） */
  walkSpeed: number;
  /** 地上で入力方向へ加速する量（タイル/秒²） */
  groundAccel: number;
  /** 地上で入力をやめたときの減速量（タイル/秒²） */
  groundDecel: number;
  /** 空中での加速量 */
  airAccel: number;
  /** 空中で入力をやめたときの減速量 */
  airDecel: number;
  /** ジャンプ長押し時の最高到達高さ（タイル） */
  maxJumpHeight: number;
  /** ジャンプ短押し時の最低到達高さ（タイル） */
  minJumpHeight: number;
  /** 長押しジャンプで頂点に達するまでの秒数 */
  timeToApex: number;
  /** 落下中の重力倍率（1より大きいと素早く落ちる） */
  fallGravityMultiplier: number;
  /** 落下速度の上限（タイル/秒） */
  maxFallSpeed: number;
  /** 足場を離れてもジャンプできる猶予（秒） */
  coyoteTime: number;
  /** 着地前のジャンプ入力を覚えておく時間（秒） */
  jumpBuffer: number;
  /** 当たり判定の幅（タイル） */
  width: number;
  /** 当たり判定の高さ（タイル） */
  height: number;
}

export interface DerivedParams {
  /** 上昇中の重力（タイル/秒²、下向き正） */
  gravity: number;
  /** ジャンプ初速（上向きの大きさ） */
  jumpVelocity: number;
  /** ボタンを離したときに抑える上昇速度 */
  minJumpVelocity: number;
}

/** 高さと頂点到達時間から重力と初速を求める（h = v²/2g, t = v/g）。 */
export function derive(p: PlayerParams): DerivedParams {
  const gravity = (2 * p.maxJumpHeight) / (p.timeToApex * p.timeToApex);
  const jumpVelocity = gravity * p.timeToApex;
  const minH = Math.min(p.minJumpHeight, p.maxJumpHeight);
  const minJumpVelocity = Math.sqrt(2 * gravity * minH);
  return { gravity, jumpVelocity, minJumpVelocity };
}
