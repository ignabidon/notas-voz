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
    labels = []
    for attempt in range(10):
        path = f"/sdcard/dv-{attempt}.xml"
        try:
            output = shell("uiautomator", "dump", path)
            if "ERROR:" in output:
                time.sleep(2)
                continue
            root = ET.fromstring(shell("cat", path))
        except subprocess.CalledProcessError as error:
            if error.returncode != 137:
                raise
            time.sleep(3)
            continue
        # Algunas imágenes API 35 muestran este ANR del lanzador durante
        # el arranque en frío. Nunca cerrar ni ignorar un ANR de DictaVoz.
        if any(n.get("package") == "android" and
               n.get("text", "").replace("’", "'") == "Pixel Launcher isn't responding"
               for n in root.iter("node")):
            action = "wait" if attempt == 0 else "close app"
            button = next((n for n in root.iter("node") if n.get("package") == "android"
                           and n.get("text", "").lower() == action), None)
            if button is not None:
                print("Aviso de Pixel Launcher en el emulador:", action)
                tap_node(button)
                time.sleep(3)
                continue
        labels = []
        for el in root.iter("node"):
            text = (el.get("text", "") + " " + el.get("content-desc", "")).strip()
            if text:
                labels.append(text[:50])
            if label in ("Guardar", "Cuadernos") and not text.startswith(label):
                continue
            if label.casefold() not in text.casefold():
                continue
            if tap_node(el, tap):
                return
        time.sleep(1)
    raise RuntimeError((label, labels))


def tap_node(el, tap=True):
    x, y, right, bottom = map(int, re.findall(r"\d+", el.get("bounds")))
    if right <= x or bottom <= y:
        return False
    if tap:
        shell("input", "tap", str((x + right)//2), str((y + bottom)//2))
        time.sleep(1)
    return True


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
