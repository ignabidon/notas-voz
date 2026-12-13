"""Ejecutar únicamente en un emulador vacío de Actions. Sin acceso privilegiado."""
import os
import re
import subprocess
import sys
import time
from xml.etree import ElementTree as ET

old, new, package = sys.argv[1:]
marker = "X901DV" + os.environ["GITHUB_RUN_NUMBER"]


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, timeout=120).strip()


def shell(*args):
    return adb("shell", *args)


def start():
    shell("am", "start", "-W", "-n", package + "/ar.dictavoz.app.MainActivity")
    time.sleep(5)


def find(label, tap=True):
    for _ in range(6):
        shell("uiautomator", "dump", "/sdcard/dv.xml")
        root = ET.fromstring(shell("cat", "/sdcard/dv.xml"))
        labels = []
        for el in root.iter("node"):
            text = (el.get("text", "") + " " + el.get("content-desc", "")).strip()
            if text:
                labels.append(text[:50])
            if label in ("Guardar", "Cuadernos") and not text.startswith(label):
                continue
            if label.casefold() not in text.casefold():
                continue
            x, y, right, bottom = map(int, re.findall(r"\d+", el.get("bounds")))
            if right > x and bottom > y:
                if tap:
                    shell("input", "tap", str((x + right)//2), str((y + bottom)//2))
                    time.sleep(1)
                return
        time.sleep(1)
    raise RuntimeError((label, labels))


if os.environ.get("GITHUB_ACTIONS") != "true" or shell("getprop", "ro.kernel.qemu") != "1":
    raise RuntimeError("Requiere un emulador desechable")
print(adb("install", old))
start()
find("Cuadernos")
find("Nota en cuaderno nuevo")
shell("input", "text", marker)
time.sleep(2)
# La consulta del IME puede fallar durante el cambio de foco. Evitar un
# Atrás a ciegas, que con teclado oculto sacaría al usuario del editor.
for attempt in range(3):
    try:
        ime = shell("dumpsys", "input_method")
        if "mInputShown=true" in ime:
            shell("input", "keyevent", "BACK")
            time.sleep(1)
        break
    except subprocess.CalledProcessError:
        time.sleep(1)
else:
    shell("input", "keyevent", "KEYCODE_ESCAPE")
    time.sleep(1)
find("Guardar")
time.sleep(2)
find(marker, False)
shell("am", "force-stop", package)
print(adb("install", "-r", new))
start()
find("Cuadernos")
find(marker, False)
print("OK: la nota sintética sobrevivió a la instalación con adb install -r")
