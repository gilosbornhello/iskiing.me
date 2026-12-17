from rig import assemble
import json
import time
from survey import CACHE, PUBLIC, SOURCE
from terrain import Terrain
from paint import paint

if __name__=='__main__':
    start=time.time()
    terrain=Terrain()
    vertices,faces=terrain.mesh()
    poles=assemble(terrain)
    population=paint(terrain,poles)
    print(f"Surface & ecosystems ready in {time.time()-start:.1f}s.")
