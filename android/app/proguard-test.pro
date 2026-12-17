# SOLO para la prueba de CI que instrumenta el release minificado (-PdvTestBuildType=release).
# El APK de instrumentación usa estas bibliotecas desde la app. No se aplica al APK que se entrega.
-dontobfuscate
-keep class androidx.** { *; }
-keep class kotlin.** { *; }
-keep class kotlinx.** { *; }
-keep class com.google.** { *; }
-dontwarn **
