import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { OfficeScene } from './scenes/OfficeScene';
import { QueueSimulation, SimCallbackEvent } from './simulation/QueueSimulation';
import { CounterId, SimulationSnapshot } from './types';

interface GameCanvasProps {
  sim: QueueSimulation;
  ambientDemo?: boolean;
  selectedCounterId?: CounterId | null;
  reducedMotion?: boolean;
  onCounterSelect?: (id: CounterId) => void;
  onCounterJoinRequest?: (id: CounterId) => void;
  onSnapshot?: (snap: SimulationSnapshot) => void;
  onSimEvent?: (ev: SimCallbackEvent) => void;
  className?: string;
}

export function GameCanvas({
  sim,
  ambientDemo = false,
  selectedCounterId = 'A',
  reducedMotion = false,
  onCounterSelect,
  onCounterJoinRequest,
  onSnapshot,
  onSimEvent,
  className = '',
}: GameCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<OfficeScene | null>(null);

  // Store latest callbacks in refs so Phaser doesn't tear down on React re-renders
  const cbRef = useRef({
    onCounterSelect,
    onCounterJoinRequest,
    onSnapshot,
    onSimEvent,
  });
  cbRef.current = {
    onCounterSelect,
    onCounterJoinRequest,
    onSnapshot,
    onSimEvent,
  };

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO, // WebGL with automatic Canvas fallback
      parent,
      backgroundColor: '#171C24',
      width: parent.clientWidth || 960,
      height: parent.clientHeight || 600,
      antialias: true,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [],
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;

    const officeScene = new OfficeScene();
    sceneRef.current = officeScene;
    game.scene.add('OfficeScene', officeScene, true, {
      sim,
      ambientDemo,
      reducedMotion,
      callbacks: {
        onCounterSelect: (id: CounterId) => cbRef.current.onCounterSelect?.(id),
        onCounterJoinRequest: (id: CounterId) => cbRef.current.onCounterJoinRequest?.(id),
        onSnapshot: (snap: SimulationSnapshot) => cbRef.current.onSnapshot?.(snap),
        onSimEvent: (ev: SimCallbackEvent) => cbRef.current.onSimEvent?.(ev),
      },
    });

    return () => {
      sceneRef.current = null;
      game.destroy(true);
      gameRef.current = null;
    };
  }, [sim, ambientDemo]);

  useEffect(() => {
    sceneRef.current?.setSelectedCounter(selectedCounterId ?? null);
  }, [selectedCounterId]);

  useEffect(() => {
    sceneRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full overflow-hidden select-none ${className}`}
      aria-label="Interactive isometric college administrative office simulation"
    />
  );
}
