# Publicar Honda Maintenance Web en GitHub Pages

GitHub Pages publica solo la versión web estática, sin instalar la app nativa ni programar notificaciones. Los registros se guardan en el navegador; los de otro dispositivo o dominio no aparecen automáticamente en Pages.

## Primera publicación

1. Integrá la rama de despliegue en `develop`.
2. En **Settings → Pages**, elegí **GitHub Actions** como origen de **Build and deployment**. No elijás **Deploy from a branch**: Pages debe recibir la web exportada, no el código de Expo.
3. En **Actions → Deploy Honda Web to GitHub Pages → Run workflow**, seleccioná `develop` y ejecutalo. Si el primer intento automático ocurrió antes de habilitar Pages, ejecutalo nuevamente después de configurarlo.
4. Cuando termine el paso **Publish GitHub Pages**, abrí el enlace que muestra el entorno `github-pages`. Sin dominio propio, la dirección esperada es `https://fabiobenavides.github.io/my-cr-honda-maintenance/`.

Después de habilitar Pages, cualquier actualización de `develop` (incluidos los merges) dispara el workflow. Solo `develop` puede desplegar; el sitio no cambia si falla la exportación. El workflow no hace builds nativos ni agrega archivos compilados a la rama.

## Probar la exportación localmente

En PowerShell, con Node.js 24:

```powershell
npm ci
$env:HONDA_WEB_BASE_PATH = '/my-cr-honda-maintenance'
npx expo export --platform web
Remove-Item Env:HONDA_WEB_BASE_PATH
```

`dist/` es el resultado. Para probarlo localmente bajo la misma ruta, serví una carpeta que contenga los archivos exportados dentro de `my-cr-honda-maintenance/`. Sin `HONDA_WEB_BASE_PATH` Expo conserva la configuración habitual. En GitHub Actions el workflow obtiene este valor de la configuración de Pages.

Fuentes: [Expo Web en GitHub Pages](https://docs.expo.dev/guides/publishing-websites/#github-pages) y [workflows de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
