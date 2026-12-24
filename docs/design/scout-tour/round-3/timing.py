"""python3 timing.py: speaks five lines of round 2 and their round 3 lines with ffmpeg's own offline voice (flite), only to time them. No sound is kept."""
import subprocess,tempfile,os,re
P=[('gap','No radishes all summer. Press the gap, I’ve got ideas.','There are no beans for four weeks in August.'),('approve','Good with it? Approve it. Short? Type what you’ve got.','I type five and press Approve. The chef hears back.'),('putoff','Too wet out there? Press the job, put it off.','Can’t get to one today? Press it, then Tomorrow.'),('sow','Both beds are empty then. Sow June eighth, then June twenty-ninth.','One gets sown June eighth, the other June twenty-ninth.'),('week','Look it over, then approve. Nothing’s sent till you do.','Autopilot wants more water Saturday. Approve it, or leave it.')]
W=lambda t:len(t.split());E=lambda t:W(t)/150*60+len(re.findall('[.?!]',t))*.33
def d(t):
    with tempfile.TemporaryDirectory() as f:
        open(f+'/t','w').write(t.replace('’',"'"));o=f+'/o.wav'
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',f'flite=textfile={f}/t:voice=slt',o],check=True)
        return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',o]))
tot=[0]*4
for n,a,b in P:
    r=[d(a),E(a),d(b),E(b)];tot=[x+y for x,y in zip(tot,r)];print(f'{n:8} before {r[0]:.1f} s heard, {r[1]:.1f} worked out | after {r[2]:.1f} heard, {r[3]:.1f} worked out')
print('all five', ' '.join(f'{x:.1f}' for x in tot))
