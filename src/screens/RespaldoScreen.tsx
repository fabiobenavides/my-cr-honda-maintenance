import { useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import { Card, ErrorText, PrimaryButton, SecondaryButton } from '../components/ui';
import { useApp } from '../context/AppContext';
import { type CarBackup } from '../lib/backup-model';
import { pickNativeBackup, pickWebBackup, shareBackup } from '../lib/backup-files';
import { confirm } from '../lib/confirm';
import { colors, spacing } from '../theme';
import { vehicleLabel } from '../types';

export default function RespaldoScreen() {
  const { exportBackup, restoreBackup } = useApp();
  const [includePhotos, setIncludePhotos] = useState(true);
  const [selected, setSelected] = useState<CarBackup>();
  const [working, setWorking] = useState<'export' | 'pick' | 'restore'>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const busy = useRef(false);
  usePreventRemove(Boolean(working), () => {});
  function start(action: NonNullable<typeof working>) {
    if (busy.current) return false;
    busy.current = true; setWorking(action); setError(''); setMessage(''); return true;
  }
  function finish() { busy.current = false; setWorking(undefined); }
  function failure(e: unknown) {
    setError(e instanceof Error ? e.message : 'No pudimos completar la operación. Intentá de nuevo.');
  }
  async function exportFile() {
    if (!start('export')) return;
    try {
      await shareBackup(await exportBackup(includePhotos));
      setMessage(Platform.OS === 'web' ? 'Descarga solicitada. Guardá el archivo en un lugar seguro.'
        : 'El menú de compartir se cerró. Verificá que hayas guardado el archivo.');
    } catch (e) { failure(e); }
    finally { finish(); }
  }
  async function pickFile() {
    if (!start('pick')) return;
    setSelected(undefined);
    try {
      const result = await (Platform.OS === 'web' ? pickWebBackup() : pickNativeBackup());
      if (result) setSelected(result);
    } catch (e) { failure(e); }
    finally { finish(); }
  }
  async function apply() {
    if (!selected || !start('restore')) return;
    try {
      const ok = await confirm('Reemplazar los datos actuales',
        'Se reemplazará el vehículo, kilometraje, revisiones, arreglos, inspecciones, marchamos y sus fotos. Exportá primero un respaldo propio si querés conservarlo. Esta operación no combina historiales.' + (selected.photosIncluded === false ? ' Este archivo no incluye fotos; los registros restaurados quedarán sin imágenes.' : ''),
        { confirmText: 'Reemplazar', cancelText: 'Cancelar', destructive: true });
      if (!ok) return;
      if (await restoreBackup(selected, ok)) {
        setSelected(undefined);
        setMessage('Respaldo restaurado. El plan y los recordatorios se recalcularon.');
      }
    } catch (e) { failure(e); }
    finally { finish(); }
  }
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card style={styles.stack}>
        <Text style={styles.title}>Llevá tus datos a otro dispositivo</Text>
        <Text style={styles.text}>El respaldo JSON incluye el vehículo, su kilometraje, revisiones, arreglos, inspecciones, marchamos y fotos.</Text>
        <Text style={styles.hint}>El archivo contiene información personal y no está cifrado. Guardalo en un lugar seguro y compartilo solo con quien querás. No se envía automáticamente a ningún servidor.</Text>
        <View style={styles.option}>
          <View style={styles.optionText}>
            <Text style={styles.text}>Incluir fotos</Text>
            <Text style={styles.hint}>Desactivá esta opción para crear un archivo más liviano, sin borrar las fotos de la app.</Text>
          </View>
          <Switch accessibilityLabel="Incluir fotos" value={includePhotos} onValueChange={setIncludePhotos} disabled={Boolean(working)} />
        </View>
        <PrimaryButton label="Exportar respaldo" onPress={() => void exportFile()} loading={working === 'export'} disabled={Boolean(working)} />
      </Card>
      <Card style={styles.stack}>
        <Text style={styles.title}>Importar respaldo</Text>
        <Text style={styles.text}>Seleccioná un archivo de My Car Maintenance (hasta 64 MB). Te pediremos confirmación antes de reemplazar todo lo guardado.</Text>
        <PrimaryButton label="Elegir archivo JSON" onPress={() => void pickFile()} loading={working === 'pick'} disabled={Boolean(working)} />
        {selected ? <>
          <Text style={styles.text}>{selected.data.vehicle ? vehicleLabel(selected.data.vehicle) : 'Sin vehículo'}</Text>
          <Text style={styles.hint}>
            {selected.data.history.length} revisiones · {selected.data.repairs.length} arreglos · {selected.data.inspections.length} inspecciones · {selected.data.marchamos.length} marchamos
          </Text>
          {selected.photosIncluded === false ? <Text style={styles.hint}>Este respaldo no incluye fotos. Si lo restaurás, los registros quedarán sin imágenes.</Text> : null}
          <PrimaryButton label="Restaurar respaldo" onPress={() => void apply()} loading={working === 'restore'} disabled={Boolean(working)} />
          {!working ? <SecondaryButton label="Cancelar importación" onPress={() => setSelected(undefined)} /> : null}
        </> : null}
        {working === 'restore' ? <Text style={styles.hint}>No cerrés la app mientras se restaura el respaldo.</Text> : null}
      </Card>
      <ErrorText message={error} />
      {message ? <Text style={styles.text}>{message}</Text> : null}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  stack: { gap: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  optionText: { flex: 1 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  text: { fontSize: 15, color: colors.ink },
  hint: { fontSize: 14, color: colors.muted },
});
