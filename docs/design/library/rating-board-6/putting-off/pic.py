"""python3 pic.py [scale] [-s]: draws board.js as putting-off.png and .webp, with the pages and checks of ../timeline/pic.py."""
import sys,os
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H+'/../timeline')
import importlib.util
s=importlib.util.spec_from_file_location('tp',H+'/../timeline/pic.py');tp=importlib.util.module_from_spec(s);sys.dont_write_bytecode=True;s.loader.exec_module(tp)
tp.run(H+'/board.js','putting-off',(H+'/po.css',H+'/po.js'))
