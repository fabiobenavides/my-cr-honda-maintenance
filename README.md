# My Car Maintenance

App en español para llevar el plan de mantenimiento de tu carro. El primer plan soportado es el de Honda según la agencia **FACO** (Franz Amrhein & Co.) en Costa Rica. El plan es el mismo para todos los modelos Honda de la agencia.

> App independiente. No está afiliada, patrocinada ni respaldada por Honda ni por Franz Amrhein & Co. (FACO). Las marcas mencionadas pertenecen a sus dueños.

Está hecha con **Expo** y **React Native** en TypeScript. Podés generar un APK de Android sin escribir código nativo.

## Qué hace

1. **Registrar carro.** Por ahora la marca queda fija en Honda. Elegís el modelo (Civic, CR-V, HR-V, Pilot, Accord, City u otros), el año, el kilometraje actual y los kilómetros promedio por mes. También podés agregar el número de placa y hasta 6 fotos opcionales del carro.
2. **Plan.** Lista las próximas revisiones por kilometraje, con fecha estimada según lo que manejás al mes. La siguiente revisión va destacada. **Plan → Registrar kilometraje** admite lecturas manuales y también incorpora el kilometraje opcional de inspecciones, reinspecciones y marchamos. Con al menos dos fechas distintas calcula el promedio mensual; si faltan datos usa el promedio que anotaste al configurar el vehículo. No duplica lecturas del mismo día ni usa datos que contradigan la secuencia del odómetro. Se conservan los límites por tiempo del manual.
3. **Detalle de revisión.** Tareas agrupadas por área, con las marcas *si aplica*, *solo mano de obra* y *si amerita*. En la Revisión B también se listan los repuestos incluidos.
4. **Historial.** Registrás servicios hechos (fecha, km, taller, costo y hasta 5 fotos opcionales, por ejemplo la factura o un escaneo) en el teléfono, con AsyncStorage. Desde **Historial → Editar** podés corregir una revisión sin duplicarla ni cambiar el kilometraje actual del carro. Las fotos existentes se conservan si cancelás. Al registrar una revisión elegí 5.000 km (predeterminado), 10.000 km u Otro (1 a 100.000 km). La app calcula desde el km real guardado, mantiene los hitos B/radiador y extras del manual aplicable si llegan antes, y conserva los avisos por tiempo. El Plan se basa en la última revisión por kilometraje; los registros antiguos sin intervalo conservan el cálculo anterior. El intervalo se incluye en el respaldo JSON.
5. **Arreglos independientes.** Anotás arreglos que le hacés al carro fuera del plan (una batería, una llanta, un golpe): fecha, qué se le hizo, monto en colones, y de forma opcional el taller o lugar, el kilometraje y hasta 5 fotos. Se registran cuando pasan, no se estiman por kilometraje y no cambian las revisiones sugeridas. Si traen un kilometraje mayor al actual del carro, se actualiza, igual que con los servicios. En el historial aparecen junto a las revisiones, ordenados por fecha, con la etiqueta *Arreglo* y el total gastado.
6. **Recordatorio.** Programa una notificación local para la fecha estimada de la próxima revisión (`expo-notifications`). Si por tiempo toca antes, usa esa fecha.
7. **Recordatorios por tiempo.** Además del kilometraje, el aceite vence a los 6 meses (programa riguroso) y el líquido de frenos a los 3 años, lo que ocurra primero. Se cuentan desde el último servicio que los hizo o, si no hay, desde que registraste el carro. Se muestran en el Plan y, en Android/iOS, como notificación.
8. **Referencia del manual de Honda (CR-V 2017–2022).** En el detalle de cada revisión, al lado de cada tarea de FACO se muestra entre paréntesis el intervalo que propone el manual, si lo da (por ejemplo, *Cambio de bujías (Honda: cada 100.000 km)*). Bujías y refrigerante traen una nota para consultar en la agencia si el cambio es necesario. También se agregan, aparte del plan de FACO y con la etiqueta *Recomendado por el manual de Honda*, la revisión de la correa de accesorios (cada 40.000 km), el filtro de combustible en uso riguroso (110.000 km) y el juego de válvulas (120.000 km). Los intervalos de FACO no cambian.
9. **Tareas por modelo.** En el CR-V (2017 en adelante, freno de estacionamiento eléctrico) se oculta el ajuste de freno de mano, y desde 2012 (dirección eléctrica) el líquido de dirección hidráulica. En los demás modelos se mantienen.

Fuente de los puntos 7 a 9: [Manual del propietario Honda CR-V 2021](https://www.hondauniversidad.mx/static/agency-go-virtual/Honda/Manuales-Honda/CR-V/MANUAL_CR-V_2021.pdf), "Programa de mantenimiento", pp. 667–677 (tabla general de países; motor 2,4 L sin turbo).

### Plan de mantenimiento soportado: Honda (FACO, Costa Rica)

- **Revisión A** (Servicio Express) cada **5.000 km**.
- **Revisión B** cada **20.000 km**. Cuando coincide con una A, la B la reemplaza.
- A los **80.000 km** (y múltiplos), la B incluye cambio de líquido de radiador.


## Capturas de pantalla

Estas capturas son de la versión web, con datos de ejemplo (Honda Civic 2020, placa BCD123, 45.000 km, 1.200 km/mes y una foto de ejemplo).

<table>
  <tr>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/01-registrar.png" alt="Pantalla para registrar el carro, con número de placa y una foto de ejemplo" width="220" />
      <br /><sub>Registrar el carro, con placa y foto</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/02-plan.png" alt="Pantalla del plan con la placa, la foto y las próximas revisiones" width="220" />
      <br /><sub>Plan de mantenimiento, con placa y foto</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/03-detalle-revision-b.png" alt="Detalle de una Revisión B" width="220" />
      <br /><sub>Detalle de una Revisión B</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/screenshots/04-historial.png" alt="Pantalla de historial con un servicio de ejemplo" width="220" />
      <br /><sub>Historial de servicios</sub>
    </td>
  </tr>
</table>

## Cómo correrla

Necesitás Node.js 18 o superior y la app **Expo Go** en el teléfono.

```bash
git clone https://github.com/fabiobenavides/my-cr-honda-maintenance.git
cd my-cr-honda-maintenance
npm install
npx expo start
```

Escaneá el código QR con Expo Go (Android) o con la cámara (iPhone). También podés pulsar `a` para abrir el emulador de Android si lo tenés instalado.

## Cómo generar el APK (sin código nativo)

**Último APK:** [descargar build preview](https://expo.dev/accounts/fabiobenavides/projects/my-car-maintenance/builds/9a26e7ca-82a6-43c2-8622-af901ec9a0ca)

El perfil `preview` de EAS produce un APK que podés instalar en el teléfono.

Para conservar los datos al actualizar, reutilizá la firma existente y el código de versión administrado por EAS. Seguí la [guía de actualizaciones APK sin reinstalar](docs/android-updates.md) antes del primer build con esta configuración.

```bash
npm i -g eas-cli
eas login
eas build -p android --profile preview
```

La primera vez EAS te va a pedir crear el proyecto en tu cuenta de Expo. Cuando termine, te da un enlace para descargar el APK.

El paquete de Android es `com.fabiobenavides.mycarmaintenance`. Este identificador hay que dejarlo definido **antes de publicar por primera vez en Google Play**, porque después no se puede cambiar.

## Scripts

```bash
npm start          # npx expo start
npm test           # pruebas unitarias de la lógica de calendario
npm run typecheck  # npx tsc --noEmit
```

## Estructura del proyecto

```
App.tsx                      # Navegación (registro, plan, detalle, historial)
app.json                     # Configuración de Expo y paquete de Android
eas.json                     # Perfil preview → APK
src/data/faco-honda.ts       # Plan FACO, pensado para sumar otras marcas después
src/data/honda-manual.ts     # Intervalos, notas, extras y límites por tiempo del manual Honda CR-V 2021
src/lib/schedule.ts          # Lógica pura: qué revisión toca y fechas estimadas
src/lib/schedule.test.ts     # Pruebas Jest
src/lib/storage.ts           # Persistencia local con AsyncStorage
src/lib/notifications.ts     # Recordatorio de la próxima revisión
src/screens/                 # Pantallas en español
src/lib/repairs.ts           # Arreglos independientes: validación, historial combinado y total
src/context/AppContext.tsx   # Vehículo, historial y arreglos
```

Los datos del plan están separados de la interfaz: `brand` / `dealer` → plan. Más adelante se pueden agregar otras agencias o marcas sin reescribir las pantallas.

## Notas

- Las fechas se muestran en español de Costa Rica (`es-CR`, zona `America/Costa_Rica`).
- Los costos del historial van en colones (₡).
- El recordatorio pide permiso de notificaciones. Si lo denegás, el plan y el historial siguen funcionando.
- En la web, las fotos se guardan en el almacenamiento del navegador, que es limitado. Las imágenes muy grandes se reducen al guardarlas; aun así, varias fotos pueden llenar ese espacio. En el celular no pasa eso.
- Esta app no sustituye el criterio del taller; es una guía del plan publicado por la agencia.

## Features (English summary)

> Independent app. Not affiliated with, sponsored by, or endorsed by Honda or Franz Amrhein & Co. (FACO). Trademarks belong to their respective owners.

- **Register a car.** Honda is the only supported brand for now. Choose the model (Civic, CR-V, HR-V, Pilot, Accord, City, or other), year, current mileage, and average kilometers per month. You can also add a license plate number and up to 6 optional photos of the car.
- **Maintenance plan.** Upcoming FACO-style Honda services by mileage, with an estimated date based on monthly driving. The next service is highlighted.
  - Revision A (Express Service) every 5,000 km.
  - Revision B every 20,000 km. When it coincides with an A, B replaces it.
  - Every 80,000 km (and multiples), Revision B includes a radiator coolant change.
- **Next-service interval.** When logging a service, choose 5,000 km (default), 10,000 km, or a custom whole-km interval (1–100,000). The plan starts from actual recorded mileage and never skips earlier B/coolant or applicable manual-extra milestones; time reminders remain. The latest record by mileage controls the plan, legacy records retain the previous schedule, and JSON backup includes the choice.
- **Revision detail.** Tasks grouped by area, with flags such as *if applicable*, *labor only*, and *if warranted*. Revision B also lists included parts.
- **Register a service.** Log completed work (date, mileage, workshop, and cost in Costa Rican colones) with up to 5 optional photos, such as an invoice, a scan, or a test result.
- **Service history.** Review past services and repairs, open photos in a full-screen viewer, and delete records (including on web).
- **Independent repairs.** Log work done outside the maintenance plan (a battery, a tire, body work) when it happens: date, what was done, and amount in colones, plus optional workshop/place, mileage, and up to 5 photos. Repairs are not estimated by mileage and do not change the suggested services; if a repair's mileage is higher than the car's current mileage, it is updated, just like with services. They appear in the history next to services, sorted by date, labeled *Arreglo*, with a total spent.
- **Reminder.** On Android and iOS, schedules a local notification for the estimated date of the next service (`expo-notifications`), or the time-based date if it comes first. Reminders are not scheduled on web.
- **Time-based reminders.** Besides mileage, engine oil is due every 6 months (severe schedule) and brake fluid every 3 years, whichever comes first, counted from the last service that did them (or from when the car was registered).
- **Honda owner's manual reference (CR-V 2017–2022).** The revision detail shows, in parentheses next to each FACO task, the interval from Honda's manual when it gives one (e.g. spark plugs every 100,000 km), with a note on spark plugs and coolant to ask the dealer whether the change is needed. Extra items not in the FACO plan are labeled *Recomendado por el manual de Honda*: drive belt inspection (every 40,000 km), fuel filter under severe use (110,000 km) and valve clearance (120,000 km). FACO intervals are unchanged.
- **Model-specific tasks.** For the CR-V, the handbrake adjustment (electric parking brake, 2017+) and power steering fluid (electric steering, 2012+) are hidden.
- Source: [Honda CR-V 2021 owner's manual (Spanish)](https://www.hondauniversidad.mx/static/agency-go-virtual/Honda/Manuales-Honda/CR-V/MANUAL_CR-V_2021.pdf), maintenance schedule, pp. 667–677 (general-countries table, 2.4 L non-turbo).
- **Local storage.** Vehicle, history, and repairs are saved on the device with AsyncStorage.
- **Built with Expo and React Native** (TypeScript), for Android, iOS, and web.

### Respaldo de datos / Data backup

Desde **Plan → Exportar / importar respaldo** (o **Importar respaldo** al registrar el vehículo), exportá un archivo JSON con el vehículo, lecturas de kilometraje, revisiones, arreglos, inspecciones DEKRA, marchamos y las fotos disponibles. En web se descarga; en Android/iOS se abre el menú de compartir para guardar o enviar el archivo. No requiere conexión ni servidores. **Incluir fotos** está activado por defecto. Desactivalo para generar un archivo más liviano que conserva todos los registros sin imágenes; no modifica ni borra las fotos del dispositivo. Si falta una foto y la opción está activada, se cancela la exportación para no entregar un respaldo incompleto.

Para restaurar, seleccioná el archivo JSON de My Car Maintenance (máximo 64 MB, fotos individuales hasta 12 MB). Revisá el resumen y confirmá el reemplazo de **todos** los datos: no combina historiales. Exportá primero una copia del dispositivo de destino. Si el respaldo incluye fotos, se guardan las imágenes en el archivo, no solo sus rutas. Si se exportó sin fotos, se avisa antes de restaurar que el historial importado quedará sin imágenes; si falla la validación, la copia de fotos o el almacenamiento, se conservan los datos actuales. El plan y las notificaciones locales se recalculan a partir de lo restaurado. La versión web depende de la cuota de almacenamiento del navegador; respaldos grandes pueden requerir la app nativa. El archivo no está cifrado y contiene información personal. Guardalo y compartilo con cuidado.

From **Plan → Exportar / importar respaldo** (or **Importar respaldo** on the initial vehicle screen), export a JSON file with your car, odometer readings, maintenance, repairs, inspections, circulation permits and photos. The Include photos option is on by default; turn it off for a smaller backup without changing the photos stored on your device. Restoring a photo-free backup replaces the data and leaves imported records without images. Web downloads the file; on Android/iOS the system share sheet lets you save or send it. To restore, select a My Car Maintenance backup, review its contents and explicitly confirm replacing all current records. Back up the receiving device first. No data is uploaded automatically, the backup is not encrypted, and restoration never merges histories. Maximum file size: 64 MB (12 MB per photo); large backups may exceed browser storage limits.

### Inspección técnica vehicular (Costa Rica)

Desde **Plan → Ver inspección vehicular** se muestra la convocatoria por el último dígito de la placa de vehículos particulares: 1–9 para enero–septiembre, 0 para octubre. Si guardás la vigencia indicada en la tarjeta, se prioriza esa fecha. Si ya registraste una inspección aprobada, abrí **Historial de inspecciones → Editar vigencia DEKRA** para anotar o corregir la fecha indicada en la tarjeta; se recalculan los avisos sin modificar el resultado, la fecha de visita, el kilometraje, el monto ni las fotos. Dejarla vacía devuelve la estimación. Para automóviles particulares, el artículo 30 de la Ley 9078 establece dos años hasta cinco años modelo inclusive, y un año después. Con una inspección aprobada sin fecha oficial, la app estima la próxima convocatoria usando la placa y el año modelo. Si la estimación entraría en el régimen anual, se adelanta el aviso al primer año anual por precaución. En transición o ante una excepción, manda la vigencia de la tarjeta. Sin aprobación previa ni vigencia anotadas, la placa y el año modelo no bastan para identificar el año del ciclo bienal. No aplica a los calendarios especiales de transporte público ni al transporte de productos peligrosos.

Podés guardar el resultado, el costo en colones, el kilometraje opcional, faltas leves/graves/peligrosas y una foto del informe. Las reinspecciones y nuevas inspecciones completas quedan enlazadas al registro inicial. La fecha del informe prevalece sobre la referencia de 30 días naturales mostrada para un solo defecto grave o peligroso; una reinspección fallida no reinicia el conteo. Con dos o más defectos graves o peligrosos se indica una inspección completa, no una reinspección parcial. El aviso no acredita vigencia, prórroga ni permiso para circular. Confirmá el trámite y el vencimiento en el informe.

Los datos y las fotos se guardan en el dispositivo. Android/iOS pueden avisar a las 9 a. m. de Costa Rica el primer día del mes en que se puede adelantar la inspección y el primer día del mes correspondiente, si se permiten las notificaciones; en web se muestra el estado en el Plan y en la pantalla de inspección.

Referencias: [preguntas frecuentes de DEKRA](https://www.dekra.cr/es/preguntas-frecuentes/), [Ley de Tránsito (artículo 30)](https://sinalevi.go.cr/ResultadosNormativa/Informacion?param1=73504&param2=151475&param3=1), [publicación de COSEVI con la referencia de 30 días](https://www.csv.go.cr/documents/20126/6361202/3116-22%2Bextra%2B.pdf#page=7).

### Marchamo (Costa Rica)

En **Plan → Ver marchamo** se guarda el año de vigencia, fecha del pago, monto en colones y kilometraje opcional. Un pago de fin de año corresponde al permiso del año siguiente (por ejemplo, diciembre de 2026 → marchamo 2027, según [Hacienda](https://www.hacienda.go.cr/docs/CP59-2026IMPUESTO_A_LA_PROPIEDAD_DE_VEHICULOS.pdf)). El historial es local y editable, con un registro por vehículo y año; si anotás el kilometraje, se incorpora a la proyección del mantenimiento usando la fecha del pago. Con notificaciones habilitadas, la app programa un aviso local de diciembre si aún no anotaste el pago de ese año de vigencia. No efectúa pagos ni consulta al INS.
