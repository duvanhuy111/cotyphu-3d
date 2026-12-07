import * as THREE from 'three';

/**
 * Bộ chia sẻ tọa độ thực thời gian thực của quân cờ đang nhảy để Camera tự động phóng cận & bám sát
 * (0 re-render React, chạy 60 FPS trong useFrame).
 */
export const pawnCameraTracker = {
  isMoving: false,
  livePos: new THREE.Vector3(0, 0.2, 0),
  lastMoveEndedAt: 0,
};

export function reportPawnMoving(pos: THREE.Vector3) {
  pawnCameraTracker.isMoving = true;
  pawnCameraTracker.livePos.copy(pos);
}

export function reportPawnLanded(pos: THREE.Vector3) {
  pawnCameraTracker.livePos.copy(pos);
  pawnCameraTracker.isMoving = false;
  pawnCameraTracker.lastMoveEndedAt = performance.now();
}
