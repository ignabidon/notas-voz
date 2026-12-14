"""Audio sintético de CI para probar la ruta real. Solo en androidTest."""
from array import array
from pathlib import Path
import sys
import wave

with wave.open(sys.argv[1]) as source:
    assert source.getnchannels() == 1 and source.getsampwidth() == 2
    samples = array('h', source.readframes(source.getnframes()))
    rate = source.getframerate()
pcm = array('h', (samples[i * rate // 16000] for i in range(len(samples) * 16000 // rate)))
target = Path('android/app/src/androidTest/assets/voz.pcm')
target.parent.mkdir(parents=True, exist_ok=True)
target.write_bytes(pcm.tobytes())
