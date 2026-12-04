// ============================================================================
//  НЕПОДВИЖНЫЕ ПРЕДМЕТЫ НЕ ПЕРЕСЧИТЫВАЮТСЯ. three.js каждый кадр заново собирает матрицу каждого предмета сцены
//  из его положения, поворота и размера, даже если он не двигался: на острове это десятки тысяч домов, деревьев и камней.
//  Здесь та же работа делается только для предмета, у которого с прошлого кадра изменилось положение, поворот или размер
//  (или сдвинулся его родитель). Результат тот же самый, правил для кода игры нет: двигайте предметы как раньше.
//  Подключается один раз из js/game/scene.js. Отключить для проверки: ?slowmatrix в адресе страницы.
// ============================================================================
import * as THREE from 'three';

if (!new URLSearchParams(location.search).has('slowmatrix')) {
  THREE.Object3D.prototype.updateMatrixWorld = function updateMatrixWorld(force) {
    if (this.matrixAutoUpdate) {
      const p = this.position, q = this.quaternion, s = this.scale;
      let c = this._trs;
      if (c === undefined) { c = this._trs = new Float64Array(10); c[0] = NaN; }
      if (c[0] !== p.x || c[1] !== p.y || c[2] !== p.z || c[3] !== q._x || c[4] !== q._y || c[5] !== q._z || c[6] !== q._w || c[7] !== s.x || c[8] !== s.y || c[9] !== s.z) {
        c[0] = p.x; c[1] = p.y; c[2] = p.z; c[3] = q._x; c[4] = q._y; c[5] = q._z; c[6] = q._w; c[7] = s.x; c[8] = s.y; c[9] = s.z;
        this.matrix.compose(p, q, s);
        this.matrixWorldNeedsUpdate = true;
      }
    }
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix);
      else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      this.matrixWorldNeedsUpdate = false;
      force = true;
    }
    const children = this.children;
    for (let i = 0, l = children.length; i < l; i++) {
      const child = children[i];
      if (child.matrixWorldAutoUpdate === true || force === true) child.updateMatrixWorld(force);
    }
  };
}
