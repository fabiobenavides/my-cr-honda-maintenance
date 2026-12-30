# Actualizar Android sin desinstalar / Android in-place updates

## Español

My Car Maintenance usa EAS Build. El paquete existente `com.fabiobenavides.mycarmaintenance` no cambia. Conservá el **keystore existente asociado al proyecto** en Expo; no generés otro ni lo sustituyás solo porque EAS lo ofrezca. La firma debe coincidir con la APK que ya instalaste. El perfil `preview` continúa generando APK de instalación directa y `production` App Bundle. Ambos perfiles Android reutilizan credenciales remotas y comparten el contador de versionCode administrado por Expo; cada compilación nueva lo aumenta. No cambiamos la configuración de iOS ni el flujo web (la fuente de números de compilación de EAS es global; iOS no incrementa automáticamente y puede requerir inicializar su número remoto si se utiliza en el futuro).

### Verificación única antes del siguiente build

1. En el proyecto correcto, iniciá sesión con `eas login`. Ejecutá `eas credentials -p android`, seleccioná preview y revisá la credencial Android existente para el identificador anterior. Conservá una copia cifrada de ese keystore y sus contraseñas bajo tu custodia. Si EAS no tiene la clave, detené el proceso y recuperá la original; no creés otra hasta verificar el certificado de la app instalada. Nunca compartás las credenciales ni las incluyás en Git.
2. Confirmá el versionCode más alto de una APK que hayas distribuido o instalado (en los detalles del build de Expo o con `apkanalyzer manifest version-code archivo.apk`). Verificá el contador remoto con `eas build:version:get -p android -e preview`.
3. Si el contador no existe o es inferior al código ya distribuido, inicializalo con ese último código usando `eas build:version:set -p android -e preview`. Si ya es igual o superior, no lo reduzcas. El próximo build lo incrementará automáticamente.
4. Desde develop con los cambios integrados, ejecutá `eas build -p android --profile preview`. No aceptés reemplazar la clave existente. Comprobá que el APK tiene el mismo paquete y certificado (por ejemplo `apksigner verify --print-certs archivo.apk`) y mayor versionCode. Instalalo sobre la app anterior sin desinstalar y verificá que el vehículo, historial y fotos siguen allí.
5. Conservá regularmente el respaldo JSON externo (Plan → Exportar/importar respaldo). Si Android rechaza el update por firma, **no desinstalés** antes de respaldar. Recuperar la clave anterior es preferible; si es imposible, será necesaria una única reinstalación y restauración.

No se configuraron ni recuperaron credenciales de Expo ni se inició un build desde esta rama. La firma real y la actualización en teléfono deben confirmarse tras la integración.

## English

My Car Maintenance already uses EAS Build. Keep its existing package `com.fabiobenavides.mycarmaintenance` and existing Expo-managed Android keystore. Do not replace or regenerate the signing key: the installed APK's certificate must match. Preview still builds a directly installable APK; production still builds an app bundle. Android profiles use remote credentials and increment the EAS-managed versionCode. The remote version source is global to EAS and future iOS builds may need remote build-number initialization; iOS auto-increment is not enabled.

Before the next build, review the existing Android credentials with `eas credentials -p android`, retain an encrypted owner-controlled backup, and verify the last distributed versionCode. Check the current remote counter with `eas build:version:get -p android -e preview`. If missing or below the highest distributed code, seed it using `eas build:version:set -p android -e preview`; never lower a higher value. Run `eas build -p android --profile preview` from develop after integration. Verify package, certificate and increased versionCode; install over the previous APK and ensure local data remains. Back up using the full JSON export before troubleshooting signature mismatches; do not uninstall until the backup is verified.

See official [EAS credentials](https://docs.expo.dev/app-signing/managed-credentials/), [version management](https://docs.expo.dev/build-reference/app-versions/) and [EAS CLI](https://docs.expo.dev/eas/cli/). No live credentials, remote counter or native build has been modified or tested by this branch.
