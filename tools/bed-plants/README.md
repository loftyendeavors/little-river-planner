# The plants in the harvest sheet's beds

`grow.py` models each crop leaf by leaf, as it is seen from above in a bed, and lights it with one sun from the upper left. `bake.py` puts three plants of a kind side by side, 160 pixels each, in `pictures/bed-<kind>.webp`. `js/bedplants.js` says which crop shows which plant, and `tools/walk_pictures.cjs` lists the pictures for the build.

```sh
pip install bpy numpy pillow                        # Blender as a Python module (GPL); used here only, never shipped
python3 grow.py renders 256 32 all 1,2,3            # about ten minutes on four cores; name kinds in place of "all" for some of them
python3 bake.py renders ../../pictures
```

`CALM` in `grow.py` holds how much detail every plant has: at 40 pixels shape, midrib and light tell a crop, and more is noise.

A new kind is a function in `grow.py`, its name in `KINDS` there, a line in `js/bedplants.js` and its name in `tools/walk_pictures.cjs`. Look at it at 40 pixels as well as large: that is its size in a bed.
