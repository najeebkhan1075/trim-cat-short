# Trim the Cat picture/sound timeline. DUR is measured voice.wav.
import json, os, wave
FPS=30
_HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(_HERE)
VOICE=os.path.join(ROOT,"voice","voice.wav")
def _voice_dur():
    with wave.open(VOICE,"rb") as w: return w.getnframes()/w.getframerate()
DUR=_voice_dur(); TOTAL=int(round(DUR*FPS)); fr=lambda f:f/FPS
WORDS=json.load(open(os.path.join(ROOT,"voice","words.json"),encoding="utf-8"))
def word_start(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["start"])
def word_end(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["end"])
SENT={0:0.0,1:4.726,2:9.815,3:14.987,4:19.713,5:24.578,6:29.416,7:34.56,8:39.23,9:41.95,10:46.146,11:50.844,12:56.1,13:60.102,14:62.459,15:64.732}
HOOK_END=SENT[1]; SETTING_END=SENT[2]; HOOP=SENT[2]; SLIP=10.849
BURST=SENT[7]; BURST_SENT=SENT[8]; BLAST=31.115; WALL=36.737
GALLONS=SENT[8]; WAVE=43.029; TEA=28.92; WAKE=57.708; SNAP=54.757
DIED2=SENT[15]; LUCKILY=SENT[7]; UNLUCKY=SENT[8]; VAT=49.604; HOOPS=SENT[10]
STRAIN=52.9; BALLOON=61.009; POP=62.168; AFTER=SENT[14]; CENTURY=SENT[15]
THEATRE=SENT[15]; STILL=SENT[15]; END=DUR
QUAKE=54.757  # "vanished" music dead stop
DROPOUT_START=QUAKE; RETURN=SENT[12]; CRASH=SNAP; BOWL_ANALOGY=SENT[13]; LAKE=SENT[15]
SECTIONS=[("hook",0.0,HOOK_END),("setting",HOOK_END,SETTING_END),("action",SETTING_END,QUAKE),("dropout",QUAKE,RETURN),("return",RETURN,BOWL_ANALOGY),("bowl",BOWL_ANALOGY,AFTER),("consequence",AFTER,LAKE),("callback",LAKE,DUR)]
def words(path): return json.load(open(path,encoding="utf-8"))
