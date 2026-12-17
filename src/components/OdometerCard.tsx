import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { formatDate, formatKm } from '../lib/format';
import { InvalidOdometerReading, mileageProjection } from '../lib/odometer';
import { colors, radius, spacing } from '../theme';
import type { Vehicle } from '../types';
import { Card, ErrorText, FieldLabel, PrimaryButton, SecondaryButton } from './ui';

export function OdometerCard({ vehicle, save }: { vehicle: Vehicle; save: (km: number) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const readings = vehicle.odometer?.readings ?? [];
  const { measured, kmPerMonth } = mileageProjection(vehicle);

  async function submit() {
    if (busy.current) return;
    const raw = value.trim();
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
      setError('Ingresá el kilometraje en números enteros, sin separadores.');
      return;
    }
    busy.current = true;
    setError(undefined);
    setSaving(true);
    try {
      await save(Number(raw));
      setStatus('Lectura guardada. El plan quedó actualizado.');
      setOpen(false);
    } catch (problem) {
      setError(problem instanceof InvalidOdometerReading
        ? problem.message
        : 'No pudimos guardar la lectura. Intentá de nuevo.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>Kilometraje</Text>
      <Text style={styles.current}>{formatKm(vehicle.currentKm)}</Text>
      <Text style={styles.hint}>
        {kmPerMonth.toLocaleString('es-CR', { maximumFractionDigits: 1 })} km/mes · {measured === null ? 'Promedio manual' : 'Según tus lecturas'}
      </Text>
      {measured === null ? (
        <Text style={styles.hint}>El promedio automático aparece con lecturas en dos días distintos.</Text>
      ) : null}
      {open ? (
        <View style={styles.form}>
          <FieldLabel>Kilometraje de hoy</FieldLabel>
          <TextInput
            accessibilityLabel="Kilometraje de hoy"
            keyboardType="number-pad"
            value={value}
            onChangeText={setValue}
            editable={!saving}
            style={styles.input}
          />
          <ErrorText message={error} />
          <Text style={styles.hint}>Si ya guardaste una lectura hoy, se actualiza la de hoy.</Text>
          <PrimaryButton label="Guardar lectura" onPress={() => void submit()} loading={saving} />
          {!saving ? <SecondaryButton label="Cancelar" onPress={() => setOpen(false)} /> : null}
        </View>
      ) : (
        <PrimaryButton
          label="Registrar kilometraje"
          onPress={() => {
            setError(undefined);
            setStatus(undefined);
            setValue(String(vehicle.currentKm));
            setOpen(true);
          }}
        />
      )}
      {status ? <Text accessibilityRole="alert" style={styles.hint}>{status}</Text> : null}
      {readings.length > 0 ? (
        <SecondaryButton
          label={showHistory ? 'Ocultar lecturas' : 'Ver lecturas de kilometraje'}
          onPress={() => setShowHistory(!showHistory)}
        />
      ) : null}
      {showHistory ? (
        <View style={styles.form}>
          {readings.slice().reverse().map((reading) => (
            <Text key={reading.date} style={styles.hint}>
              {formatDate(new Date(reading.date + 'T18:00:00Z'))} · {formatKm(reading.km)}
              {reading.source === 'inspection' ? ' · Inspección' : reading.source === 'marchamo' ? ' · Marchamo' : ' · Manual'}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  current: { fontSize: 24, fontWeight: '800', color: colors.ink },
  hint: { fontSize: 14, color: colors.muted },
  form: { gap: spacing.sm },
  input: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    color: colors.ink,
  },
});
