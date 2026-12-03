# Упаковка оригинальных коня и седла KayKit в один GLB для тестовой сцены.
from pathlib import Path
import bpy

root = Path(__file__).resolve().parents[1]
source = root / 'The Complete KayKit Collection v8' / 'KayKit Medieval Hexagon Pack 1.0.1' / 'Assets' / 'gltf' / 'units' / 'neutral'
out = root / 'art' / 'mount-demo' / 'horse.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
for name in ('horse_A', 'horse_saddle'):
    bpy.ops.import_scene.gltf(filepath=str(source / f'{name}.gltf'))
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True)
