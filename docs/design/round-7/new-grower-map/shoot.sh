# bash shoot.sh <dpr> <which...>: pictures into ./out
cd /home/claude/shop/new-grower; mkdir -p out; C="document.querySelector('.sw').style.display='none'"; D=$1; shift
s(){ PAGE="file://$PWD/map/$1.html" python3 map/app/shot.py "${@:2}" 2>&1 | grep -E "worker|ERR|FAIL|CON|Error"; }
for w in "$@"; do case $w in
 1) s field out/laptop.png 1707 842 $D "$C" out/phone.png 390 844 2 "#phone||$C" out/phone-3.png 390 844 2 "#phone||$C||PHO.garden(FIELD.parts[8])" out/t-open.png 1707 842 1 "$C||LAP.garden(FIELD.parts[8])";;
 2) s blocks out/laptop-2.png 1707 842 $D "$C" out/phone-b.png 390 844 2 "#phone||$C";;
 3) s small out/laptop-3.png 1707 842 $D "$C" out/phone-2.png 390 844 2 "#phone||$C";;
 b) s field-plain out/before-laptop.png 1707 842 $D "$C" out/before-phone.png 390 844 2 "#phone||$C" out/before-phone-3.png 390 844 2 "#phone||$C||PHO.garden(0)"
    s blocks-plain out/before-laptop-2.png 1707 842 $D "$C"
    s small-plain out/before-laptop-3.png 1707 842 $D "$C" out/before-phone-2.png 390 844 2 "#phone||$C";;
esac; done
