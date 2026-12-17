# Piloto: revisar PR de Dependabot

Pedile al agente: **«Revisá los PR abiertos de Dependabot de Honda. Recomendá el orden contra develop y no hagás cambios.»** Este piloto no usa un modelo en CI: GitHub Actions registra evidencia y el agente la interpreta bajo demanda. No comenta, aprueba, modifica ramas ni decide el merge.

## Qué revisar

1. Confirmá que el PR está abierto, que lo creó Dependabot y que apunta a `develop`. Anotá el SHA del head y si incorpora el `develop` actual. No uses resultados de un commit anterior como prueba del candidato nuevo.
2. Compará `package.json` y `package-lock.json`. Separá cambios directos y transitivos, revisá dependencias pares y detectá paquetes compartidos entre PR. Priorizá parches de seguridad verificados, luego prerrequisitos y cambios pequeños; si una actualización requiere que Expo y React Native cambien juntos, no forcés el orden ni la instalación.
3. Revisá `Security` (auditoría, TypeScript y pruebas) y `Expo dependency review` en GitHub. Abrí el resumen del job: un job verde **no** implica compatibilidad Expo; durante el piloto ese resultado es informativo para no bloquear por desajustes preexistentes. Si no pasa, compará con `develop` y revisá el motivo en los logs; un desajuste nuevo o no explicado queda pendiente.
4. Después de cada merge, actualizá el siguiente PR desde `develop` si corresponde y volvé a verificar su base y sus checks. El agente solo recomienda; no actualiza ramas ni publica comentarios sin que se le pida.

## Reproducir el reporte

En un checkout separado del candidato actualizado, sin credenciales ni datos de producción, con la versión de Node del workflow:

```sh
npm ci --no-audit --no-fund
node scripts/expo-dependency-review.mjs
```

El script ejecuta la CLI de Expo instalada desde el lockfile (`install --check` sin corregir versiones y `export --platform web` en una carpeta temporal). Usa el mapa de versiones incluido en el SDK instalado, sin consultar el servicio de Expo: es reproducible, pero no garantiza compatibilidad en un dispositivo y puede diferir de las recomendaciones en línea. Si el export falla, el script devuelve código distinto de cero. Si no se pudo instalar el lockfile, no sigás con una instalación anterior. Ante un fallo de red u otro problema de entorno, reportá la prueba como no verificada. Si un PR abierto no ejecuta el workflow porque se creó antes de incorporarlo, corré estos comandos manualmente en un entorno aislado. No uses `pull_request_target` para ejecutar código del PR.

Para **Expo, React Native y paquetes nativos**, pedí evidencia separada del APK interno de Android (el repo tiene perfil EAS `preview`) y de una prueba en el teléfono. Probá arranque, navegación y la función tocada; por ejemplo, gestos, cámara o notificaciones. El export web o un bundle JavaScript no prueban que el APK se compiló o se instaló. No inicies un build remoto ni publiques una app sin autorización.

## Formato del informe

| PR / SHA / base | Cambio y dependencias entre PR | Security | Expo / export web | APK / dispositivo | Orden, recomendación y motivo |
| --- | --- | --- | --- | --- | --- |
| Número / SHA / develop al día o no | Directo, transitivo, pares y lockfile compartido | Enlace y estado | Dos resultados separados | Compilación y prueba separados | Candidato, actualizar primero, o esperar; explicar qué falta |

Usá **no ejecutado** o **no verificado** cuando falte evidencia. Enlazá los PR y las ejecuciones; no incluyás tokens, credenciales ni datos privados en el informe.
