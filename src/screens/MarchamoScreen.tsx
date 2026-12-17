import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Badge, Card, ErrorText, FieldLabel, PrimaryButton, SecondaryButton } from '../components/ui';
import { useApp } from '../context/AppContext';
import { costaRicaDay, formatColon, formatIsoDate, formatKm, isoToDisplay } from '../lib/format';
import { buildMarchamo, DuplicateMarchamoError, marchamoCoverageYear, marchamoRecordForYear, sameMarchamoVehicle } from '../lib/marchamo';
import { colors, radius, spacing } from '../theme';
import type { MarchamoRecord } from '../types';

export default function MarchamoScreen() {
  const { vehicle, marchamos, saveMarchamo } = useApp();
  const [form, setForm] = useState<'new' | MarchamoRecord>();
  const [today] = useState(() => costaRicaDay(new Date()));
  if (!vehicle) return null;
  if (marchamos == null) {
    return <View style={styles.content}><ErrorText message="No pudimos abrir el historial de marchamos. Cerrá y volvé a abrir la app antes de registrar un pago." /></View>;
  }
  const currentYear = marchamoCoverageYear(today);
  const current = marchamoRecordForYear(marchamos, currentYear, vehicle.plate);
  const visible = marchamos.filter((record) => sameMarchamoVehicle(record, vehicle.plate));

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.stack}>
          <Text style={styles.title}>Marchamo {currentYear}</Text>
          <Badge label={current ? 'Pago registrado' : 'Sin pago registrado'} tone={current ? 'green' : 'neutral'} />
          <Text style={styles.hint}>El pago de fin de año corresponde al permiso de circulación del año siguiente.</Text>
          {current ? null : <Text style={styles.hint}>Fecha límite habitual sin recargo: 31 de diciembre de {currentYear - 1}. Confirmala con el INS.</Text>}
          <Text style={styles.hint}>Este registro es personal. No realiza el pago ni consulta su estado ante el INS.</Text>
        </Card>
        {form ? (
          <MarchamoForm
            key={form === 'new' ? form : form.id}
            existing={form === 'new' ? undefined : form}
            plate={vehicle.plate}
            onClose={() => setForm(undefined)}
            save={saveMarchamo}
          />
        ) : <PrimaryButton label="Registrar pago de marchamo" onPress={() => setForm('new')} />}

        <Text style={styles.title}>Historial de marchamos</Text>
        {!visible.length ? <Text style={styles.hint}>Todavía no hay pagos registrados.</Text> : null}
        {visible.map((record) => (
          <Card key={record.id} style={styles.stack}>
            <Text style={styles.title}>Marchamo {record.coverageYear}</Text>
            <Text style={styles.text}>{formatIsoDate(record.date)} · {formatColon(record.cost)}</Text>
            {record.km != null ? <Text style={styles.hint}>Kilometraje anotado: {formatKm(record.km)}</Text> : null}
            {!form ? <SecondaryButton label={'Editar marchamo ' + record.coverageYear} onPress={() => setForm(record)} /> : null}
          </Card>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function MarchamoForm({ existing, plate, onClose, save }: {
  existing?: MarchamoRecord;
  plate?: string;
  onClose: () => void;
  save: (record: MarchamoRecord) => Promise<void>;
}) {
  const [date, setDate] = useState(() => isoToDisplay(existing?.date ?? costaRicaDay(new Date())));
  const [coverageYear, setCoverageYear] = useState(() => String(existing?.coverageYear ?? marchamoCoverageYear(costaRicaDay(new Date()))));
  const [cost, setCost] = useState(() => existing ? String(existing.cost) : '');
  const [km, setKm] = useState(() => existing?.km == null ? '' : String(existing.km));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  async function submit() {
    if (busy.current) return;
    const now = new Date();
    const id = existing?.id ?? now.getTime() + '-' + Math.random().toString(36).slice(2, 10);
    const { record, errors: validation } = buildMarchamo({ coverageYear, date, cost, km }, now, id, existing?.plate ?? plate);
    setErrors(validation);
    if (!record) return;
    busy.current = true;
    setSaving(true);
    try {
      await save(record);
      onClose();
    } catch (problem) {
      setErrors({ save: problem instanceof DuplicateMarchamoError ? problem.message : 'No pudimos guardar el pago. Intentá de nuevo.' });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <Card style={styles.stack}>
      <Text style={styles.title}>{existing ? 'Editar pago' : 'Nuevo pago'}</Text>
      <FieldLabel>Año de vigencia</FieldLabel>
      <TextInput accessibilityLabel="Año de vigencia" value={coverageYear} onChangeText={setCoverageYear} keyboardType="number-pad" maxLength={4} style={styles.input} editable={!saving} />
      <ErrorText message={errors.coverageYear} />
      <FieldLabel>Fecha de pago</FieldLabel>
      <TextInput accessibilityLabel="Fecha de pago" value={date} onChangeText={setDate} placeholder="DD/MM/AAAA" style={styles.input} editable={!saving} />
      <ErrorText message={errors.date} />
      <FieldLabel>Monto pagado (₡)</FieldLabel>
      <TextInput accessibilityLabel="Monto pagado" value={cost} onChangeText={setCost} keyboardType="decimal-pad" style={styles.input} editable={!saving} />
      <ErrorText message={errors.cost} />
      <FieldLabel>Kilometraje (opcional)</FieldLabel>
      <TextInput accessibilityLabel="Kilometraje opcional" value={km} onChangeText={setKm} keyboardType="number-pad" style={styles.input} editable={!saving} />
      <Text style={styles.hint}>Las lecturas coherentes se usan para estimar el próximo mantenimiento.</Text>
      <ErrorText message={errors.km} />
      <ErrorText message={errors.save} />
      <PrimaryButton label="Guardar pago" onPress={() => void submit()} loading={saving} />
      {!saving ? <SecondaryButton label="Cancelar" onPress={onClose} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  stack: { gap: spacing.sm, alignItems: 'stretch' },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  text: { fontSize: 15, color: colors.ink },
  hint: { fontSize: 14, color: colors.muted },
  input: { minHeight: 45, borderColor: colors.line, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, color: colors.ink, backgroundColor: colors.white },
});
