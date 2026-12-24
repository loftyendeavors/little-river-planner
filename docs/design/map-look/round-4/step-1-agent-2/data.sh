# bash data.sh <repository>: his plan on the days drawn, into plan.js
R=$1; echo "const PLAN={" > plan.js
for d in 2027-05-05 2027-07-08 2027-09-15; do echo "'$d':$(node plan.cjs $R $d 'Front Field North' 'Front Field South' 'Front Field Extension' 'Hill Garden' 'Berry Patch')," >> plan.js; done; echo "};" >> plan.js
