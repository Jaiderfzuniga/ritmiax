# 🎧 Ritmiax

**Ritmiax** es un reproductor de música para Android que reproduce las canciones guardadas en tu teléfono. No necesita cuenta ni suscripción, y tu música nunca sale del dispositivo.

Está hecho con [Expo](https://expo.dev) y React Native.

---

## ✨ Qué trae

**Tu biblioteca**
- Escanea la música del teléfono y la organiza por canciones, listas, carpetas, álbumes, artistas y géneros.
- Búsqueda, cola de reproducción, listas propias y favoritos.
- Puedes corregir el título, el artista y la portada de cada canción, o borrar canciones.
- Copia de seguridad de tus listas, favoritos y ajustes.
- Detector de canciones duplicadas para limpiar la biblioteca.

**Para ti**
- Mixes según la hora del día, que aprenden lo que escuchas en la mañana, la tarde, la noche y la madrugada.
- Resumen del mes con tus canciones más escuchadas.
- Recomendaciones y mixes por artista, en tarjetas con forma de disco.
- Radio: a partir de una canción, arma una cola con música parecida de tu biblioteca.
- **DJ Melo Caramelo**: arma una sesión sin fin con tu música y la mezcla como un DJ. La siguiente canción entra mientras la actual se va, y corta cada canción donde quiere (mezcla rápida, normal o completa). Entre canciones te habla en voz alta y baja la música mientras lo hace.

**Reproductor**
- Tres estilos: vinilo con brazo, casete y portada.
- Gestos sobre el disco: dos toques para marcar favorita y deslizar para cambiar de canción.
- Letras sincronizadas y modo karaoke (las letras vienen de [LRCLIB](https://lrclib.net)).
- Ecualizador de 5 bandas con presets y refuerzo de graves. Solo afecta a la música de Ritmiax.
- Fundido entre canciones y temporizador para dormir.
- Velocidad de reproducción de 0,5x a 2x.
- Controles en la notificación y en la pantalla de bloqueo.

**Personalización**
- Modo claro, oscuro o automático (claro de día, oscuro de noche).
- Colores de acento, fondos de pantalla y fondos animados (Aurora y Estrellas).
- Intro animada que te saluda por tu nombre.
- Widgets para la pantalla de inicio en tres tamaños.
- Compartir la canción que suena como una tarjeta con imagen.

---

## 📲 Instalar la app (para usar)

Ritmiax todavía no está en Google Play: se instala con un archivo APK.

1. En el teléfono, abre el enlace del último APK con Chrome:
   **[Descargar Ritmiax (APK)](https://github.com/Jaiderfzuniga/ritmiax/releases/latest/download/Ritmiax.apk)**
   *(siempre baja la última versión, unos 100 MB; también está en [Releases](https://github.com/Jaiderfzuniga/ritmiax/releases))*
2. Cuando termine la descarga, toca el archivo.
3. Si Android avisa que no se pueden instalar apps de orígenes desconocidos, toca **Configuración** y activa **Permitir de esta fuente** para Chrome. Luego vuelve atrás.
4. Toca **Instalar**. Si ya tenías la app, toca **Actualizar**: no pierdes tu música ni tus ajustes.
5. Abre Ritmiax, dale permiso para acceder a tu música y la app la escanea sola.

**Actualizaciones:** los cambios pequeños llegan solos. Al cerrar y volver a abrir la app un par de veces, se descargan. Solo hace falta instalar un APK nuevo cuando se agregan funciones nativas, como pasó con el ecualizador.

> Requisitos: un teléfono Android. En iPhone no está disponible.

---

## 🛠️ Correr el proyecto (para desarrollar)

### Requisitos

- [Node.js](https://nodejs.org) 22 o superior
- [Git](https://git-scm.com)
- Una cuenta de [Expo](https://expo.dev), para compilar APKs y publicar actualizaciones

### Pasos

```bash
# 1. Clonar el repositorio
git clone https://github.com/Jaiderfzuniga/ritmiax.git
cd ritmiax

# 2. Instalar dependencias
npm install

# 3. Abrir la versión web para probar la interfaz
npx expo start --web
```

La versión web sirve para ver y probar la interfaz. Lo que depende del teléfono no funciona ahí: escanear la música, el ecualizador, los widgets, los controles en la pantalla de bloqueo y compartir como imagen.

### Revisar el código

```bash
npx tsc --noEmit   # revisa los tipos
npx expo lint      # revisa el estilo y errores comunes
```

### Compilar un APK nuevo

Se compila en la nube con [EAS Build](https://docs.expo.dev/build/introduction/):

```bash
npx eas login
npx eas build -p android --profile preview
```

Antes de compilar, sube `versionCode` en `app.json`. Al terminar, EAS entrega el enlace de descarga del APK.

Para publicarlo, descarga el APK, llámalo `Ritmiax.apk` y crea un Release en GitHub (por ejemplo `v1.0.0-b12` para el build 12):

```bash
gh release create v1.0.0-b12 Ritmiax.apk --title "Ritmiax 1.0.0 (build 12)" --notes "Qué cambió"
```

El enlace `releases/latest/download/Ritmiax.apk` del README y de la app pasa a bajar ese APK sin cambiar nada más.

### Publicar una actualización sin APK nuevo

Los cambios que solo tocan JavaScript (pantallas, diseño, lógica) se envían directo a los teléfonos con [EAS Update](https://docs.expo.dev/eas-update/introduction/):

```bash
npx eas update --branch preview --platform android --message "Qué cambió"
```

Si el cambio agrega o modifica código nativo (un paquete nuevo con partes nativas o algo en `modules/`), hay que compilar un APK nuevo.

---

## 📁 Cómo está organizado

```
src/
  app/          Pantallas (Expo Router): inicio, reproductor, cola, ecualizador,
                karaoke, ajustes, temas, bienvenida, compartir…
  components/   Piezas de la interfaz: mini reproductor, tarjetas, fondos, intro…
  lib/          Lógica: reproductor, biblioteca, mixes, letras, ecualizador,
                temporizador, copia de seguridad, estado guardado (zustand)
  widgets/      Widgets de la pantalla de inicio (Android)
modules/
  sonora-eq/    Módulo nativo propio (Kotlin) del ecualizador
assets/         Íconos, logo e imágenes de los widgets
scripts/        Scripts en Python para generar íconos y vistas previas de widgets
```

**Tecnologías principales:** Expo SDK 58, React Native 0.88, Expo Router, expo-audio (ExoPlayer/Media3), zustand y react-native-android-widget.
