import { useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { PhotoViewer } from '../components/PhotoViewer';
import { Badge, Card, ErrorText, FieldLabel, PrimaryButton, SecondaryButton } from '../components/ui';
import { useApp } from '../context/AppContext';
import { formatColon, formatIsoDate, formatKm, isoToDisplay, parseFlexibleDate } from '../lib/format';
import { buildInspection, inspectionDay, inspectionMonthLabel, inspectionStatus } from '../lib/inspections';
import { deletePhoto, persistPhoto } from '../lib/photos';
import { saveServiceWithDraftPhotos, type ServicePhotoDraft } from '../lib/service-photo-draft';
import { colors, radius, spacing } from '../theme';
import { INSPECTION_SEVERITIES, type InspectionRecord, type Vehicle } from '../types';

const typeLabel: Record<InspectionRecord['type'], string> = {
  initial: 'Inspección periódica',
  partial: 'Reinspección',
  full: 'Nueva inspección completa',
};

export default function InspeccionScreen() {
  const { vehicle, inspections, addInspection, editInspectionValidity } = useApp();
  const [editingValidityId, setEditingValidityId] = useState<string>();
  const [form, setForm] = useState<{ type: InspectionRecord['type']; initialId?: string }>();
  const [fullPhoto, setFullPhoto] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  if (!vehicle) return null;
  if (inspections == null) {
    return <View style={styles.content}><ErrorText message="No pudimos abrir el historial. Cerrá y volvé a abrir la app antes de registrar una inspección." /></View>;
  }

  const { month, intervalYears, periodic, followUp } = inspectionStatus(vehicle, inspections, now);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.stack}>
          <Text style={styles.title}>Inspección técnica vehicular</Text>
          <Text style={styles.text}>
            {month == null
              ? 'Agregá una placa que termine en número en Editar vehículo para ver el mes de convocatoria.'
              : 'Mes de convocatoria por placa: ' + inspectionMonthLabel(month) + '.'}
          </Text>
          <Text style={styles.hint}>
            Frecuencia por año modelo: {intervalYears === 2 ? 'cada dos años' : 'cada año'}.
          </Text>
          {periodic?.official ? (
            <Text style={styles.text}>Vigencia anotada: {formatIsoDate(periodic.due)}.</Text>
          ) : !periodic ? (
            <Text style={styles.hint}>
              Para saber en qué año te toca, registrá una inspección aprobada o la vigencia que indica tu tarjeta.
            </Text>
          ) : (
            <Text style={styles.hint}>
              Próxima convocatoria estimada: {inspectionMonthLabel(month!)} de {periodic.due.slice(0, 4)}.
              {periodic.due < inspectionDay(now) ? ' La fecha estimada ya pasó.' : ''}
              {' '}Confirmá el vencimiento en tu tarjeta de inspección.
            </Text>
          )}
          {periodic && !followUp && periodic.due >= inspectionDay(now) ? (
            <Text style={styles.text}>
              Podés adelantarla desde el {formatIsoDate(periodic.opens)}.{' '}
              Tu mes empieza el {formatIsoDate(periodic.starts)}.
            </Text>
          ) : null}
          <Text style={styles.hint}>
            {Platform.OS === 'web'
              ? 'En web los avisos se muestran aquí. Las notificaciones locales son para Android y iPhone.'
              : 'Los avisos se programan en este dispositivo si permitís las notificaciones.'}
          </Text>
        </Card>

        {followUp ? (
          <Card highlighted style={styles.stack}>
            <Text style={styles.title}>Inspección no aprobada</Text>
            <Text style={styles.text}>
              {followUp.type === 'full' ? 'Según los defectos registrados, corresponde una nueva inspección completa.'
                : followUp.type === 'partial' ? 'Reinspección pendiente.'
                  : 'Confirmá en el informe si te corresponde una reinspección o una inspección completa.'}
            </Text>
            {followUp.deadline && followUp.remaining != null ? (
              <Text style={styles.text}>
                {followUp.official ? 'Fecha indicada en el informe: ' : 'Fecha estimada (30 días naturales): '}
                {formatIsoDate(followUp.deadline)}.{' '}
                {followUp.remaining < 0
                  ? 'El plazo ya pasó. Confirmá qué trámite corresponde.'
                  : followUp.remaining === 0 ? 'El plazo vence hoy.' : 'Días restantes: ' + followUp.remaining + '.'}
              </Text>
            ) : null}
            <Text style={styles.hint}>Usá la fecha y las indicaciones del informe. Este aviso no autoriza circular.</Text>
            {!form && !editingValidityId && followUp.type !== 'full' ? (
              <PrimaryButton label="Registrar reinspección" onPress={() => setForm({ type: 'partial', initialId: followUp.initialId })} />
            ) : null}
            {!form && !editingValidityId ? (
              <SecondaryButton label="Registrar nueva inspección completa" onPress={() => setForm({ type: 'full', initialId: followUp.initialId })} />
            ) : null}
          </Card>
        ) : null}

        {form ? (
          <InspectionForm
            vehicle={vehicle}
            type={form.type}
            initial={inspections.find((r) => r.id === form.initialId)}
            onCancel={() => setForm(undefined)}
            save={async (record) => {
              await addInspection(record);
              setNow(new Date());
              setForm(undefined);
            }}
          />
        ) : !followUp && !editingValidityId ? <PrimaryButton label="Registrar inspección" onPress={() => setForm({ type: 'initial' })} /> : null}

        <Text style={styles.title}>Historial de inspecciones</Text>
        {inspections.length === 0 ? <Text style={styles.hint}>Todavía no hay inspecciones registradas.</Text> : null}
        {inspections.map((record) => {
          const original = record.initialId ? inspections.find((r) => r.id === record.initialId) : undefined;
          return (
            <Card key={record.id} style={styles.stack}>
              <View style={styles.row}>
                <Text style={styles.entry}>{typeLabel[record.type]}</Text>
                <Badge label={record.result === 'passed' ? 'Pasó' : 'No pasó'} tone={record.result === 'passed' ? 'green' : 'red'} />
              </View>
              <Text style={styles.hint}>{formatIsoDate(record.date)} · {formatColon(record.cost)}{record.plate ? ' · ' + record.plate : ''}</Text>
              {record.km != null ? <Text style={styles.hint}>Kilometraje: {formatKm(record.km)}</Text> : null}
              {original ? <Text style={styles.hint}>Inspección original: {formatIsoDate(original.date)}</Text> : null}
              {record.officialDate ? (
                <Text style={styles.hint}>
                  {record.result === 'passed' ? 'Vigencia: ' : 'Fecha de seguimiento indicada: '}
                  {formatIsoDate(record.officialDate)}
                </Text>
              ) : null}
              {record.result === 'passed' && editingValidityId === record.id ? (
                <ValidityEditor
                  record={record}
                  onCancel={() => setEditingValidityId(undefined)}
                  save={async (value) => {
                    await editInspectionValidity(record.id, value);
                    setNow(new Date());
                    setEditingValidityId(undefined);
                  }}
                />
              ) : record.result === 'passed' && !form && !editingValidityId ? (
                <>
                  {!record.officialDate ? <Text style={styles.hint}>Vigencia oficial sin registrar.</Text> : null}
                  <SecondaryButton label="Editar vigencia DEKRA" onPress={() => setEditingValidityId(record.id)} />
                </>
              ) : null}
              {record.defects.map((defect, index) => (
                <Text key={index} style={styles.text}>{defect.severity}: {defect.description}</Text>
              ))}
              {record.photoUris?.[0] ? (
                <Pressable onPress={() => setFullPhoto(record.photoUris?.[0] ?? null)} accessibilityRole="button" accessibilityLabel="Ver foto de la inspección">
                  <Image source={{ uri: record.photoUris[0] }} style={styles.thumb} resizeMode="cover" />
                </Pressable>
              ) : null}
            </Card>
          );
        })}
      </ScrollView>
      <PhotoViewer uri={fullPhoto} onClose={() => setFullPhoto(null)} accessibilityLabel="Informe de inspección" />
    </KeyboardAvoidingView>
  );
}

function ValidityEditor({ record, save, onCancel }: {
  record: InspectionRecord;
  save: (value: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(() => record.officialDate ? isoToDisplay(record.officialDate) : '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  async function submit() {
    if (busy.current) return;
    const date = parseFlexibleDate(value);
    if (value.trim() && (!date || date < record.date)) {
      setError('Ingresá una fecha válida igual o posterior a la inspección.');
      return;
    }
    setError('');
    busy.current = true;
    setLoading(true);
    try {
      await save(value);
    } catch {
      setError('No pudimos guardar la vigencia. Intentá de nuevo.');
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  return (
    <View style={styles.stack}>
      <FieldLabel>Vencimiento según la tarjeta DEKRA</FieldLabel>
      <TextInput accessibilityLabel="Vencimiento de la tarjeta DEKRA" style={styles.input}
        value={value} onChangeText={setValue} placeholder="DD/MM/AAAA" editable={!loading} />
      <Text style={styles.hint}>
        Usá la fecha oficial. Los avisos se recalculan con esta fecha y no se modifica el resto de la inspección.
        {' '}Si la dejás vacía, se usará la estimación por placa y año modelo.
      </Text>
      <ErrorText message={error} />
      <PrimaryButton label="Guardar vigencia" onPress={() => void submit()} loading={loading} />
      {!loading ? <SecondaryButton label="Cancelar" onPress={onCancel} /> : null}
    </View>
  );
}

function InspectionForm({ vehicle, type, initial, save, onCancel }: {
  vehicle: Vehicle;
  type: InspectionRecord['type'];
  initial?: InspectionRecord;
  save: (record: InspectionRecord) => Promise<void>;
  onCancel: () => void;
}) {
  const [date, setDate] = useState(() => isoToDisplay(inspectionDay(new Date())));
  const [cost, setCost] = useState('');
  const [km, setKm] = useState('');
  const [result, setResult] = useState<InspectionRecord['result']>();
  const [officialDate, setOfficialDate] = useState('');
  const [defects, setDefects] = useState<InspectionRecord['defects']>([]);
  const [photo, setPhoto] = useState<ServicePhotoDraft>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [picking, setPicking] = useState(false);
  const busy = useRef(false);

  async function choosePhoto(camera: boolean) {
    if (busy.current) return;
    busy.current = true;
    setPicking(true);
    setErrors((current) => ({ ...current, photo: '' }));
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) throw new Error('Activá el permiso de cámara o elegí una foto.');
      }
      const reply = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({
        mediaTypes: ['images'], quality: 0.85,
      });
      if (!reply.canceled && reply.assets[0]) {
        setPhoto({ kind: 'picked', uri: reply.assets[0].uri, mimeType: reply.assets[0].mimeType });
      }
    } catch (error) {
      setErrors((current) => ({ ...current, photo: error instanceof Error && error.message.startsWith('Activá')
        ? error.message : 'No pudimos abrir la foto. Intentá de nuevo.' }));
    } finally {
      busy.current = false;
      setPicking(false);
    }
  }

  async function submit() {
    if (busy.current) return;
    const now = new Date();
    const id = now.getTime() + '-' + Math.random().toString(36).slice(2, 10);
    const { record, errors: validation } = buildInspection({
      date, cost, km, result, officialDate, defects, type, initialId: initial?.id, plate: vehicle.plate,
    }, now, id);
    if (initial && record && record.date < initial.date) validation.date = 'Debe ser igual o posterior a la inspección original.';
    setErrors(validation);
    if (!record || Object.keys(validation).length) return;
    busy.current = true;
    setLoading(true);
    try {
      await saveServiceWithDraftPhotos(
        photo ? [photo] : [],
        (uri, mime) => persistPhoto(uri, mime, 'inspection'),
        (uri) => deletePhoto(uri, 'inspection'),
        (photoUris) => save({ ...record, photoUris }),
      );
    } catch {
      setErrors({ save: 'No pudimos guardar el registro ni sus fotos. Intentá de nuevo.' });
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  return (
    <Card style={styles.stack}>
      <Text style={styles.title}>{typeLabel[type]}</Text>
      <FieldLabel>Fecha</FieldLabel>
      <TextInput accessibilityLabel="Fecha de inspección" style={styles.input} value={date} onChangeText={setDate} placeholder="DD/MM/AAAA" />
      <ErrorText message={errors.date} />
      <FieldLabel>Monto pagado (₡)</FieldLabel>
      <TextInput accessibilityLabel="Monto pagado" style={styles.input} value={cost} onChangeText={setCost} keyboardType="decimal-pad" placeholder="0" />
      <ErrorText message={errors.cost} />
      <FieldLabel>Kilometraje (opcional)</FieldLabel>
      <TextInput accessibilityLabel="Kilometraje de la inspección" style={styles.input} value={km} onChangeText={setKm} keyboardType="number-pad" />
      <Text style={styles.hint}>Las lecturas coherentes se usan para estimar el próximo mantenimiento.</Text>
      <ErrorText message={errors.km} />
      <FieldLabel>Resultado</FieldLabel>
      <View style={styles.row}>
        <Choice label="Pasó" selected={result === 'passed'} onPress={() => { if (result !== 'passed') setOfficialDate(''); setResult('passed'); }} />
        <Choice label="No pasó" selected={result === 'failed'} onPress={() => { if (result !== 'failed') setOfficialDate(''); setResult('failed'); }} />
      </View>
      <ErrorText message={errors.result} />
      {result ? (
        <>
          <FieldLabel>{result === 'passed' ? 'Vencimiento de la tarjeta (opcional)' : 'Fecha límite del informe (opcional)'}</FieldLabel>
          <TextInput accessibilityLabel="Fecha indicada en el informe" style={styles.input} value={officialDate} onChangeText={setOfficialDate} placeholder="DD/MM/AAAA" />
          <ErrorText message={errors.officialDate} />
          {result === 'passed' ? <Text style={styles.hint}>La fecha de la tarjeta tiene prioridad sobre la estimación y se puede corregir después en el historial.</Text> : null}
        </>
      ) : null}
      <FieldLabel>Faltas según el informe</FieldLabel>
      {defects.map((defect, index) => (
        <View key={index} style={styles.stack}>
          <View style={styles.row}>
            {INSPECTION_SEVERITIES.map((severity) => (
              <Choice key={severity} label={severity} selected={defect.severity === severity} onPress={() =>
                setDefects((list) => list.map((item, i) => i === index ? { ...item, severity } : item))} />
            ))}
          </View>
          <TextInput accessibilityLabel={'Descripción de falta ' + (index + 1)} style={styles.input} value={defect.description} placeholder="Ej. Emisiones: lambda"
            onChangeText={(description) => setDefects((list) => list.map((item, i) => i === index ? { ...item, description } : item))} />
          <SecondaryButton label={'Quitar falta ' + (index + 1)} onPress={() => setDefects((list) => list.filter((_, i) => i !== index))} />
        </View>
      ))}
      <ErrorText message={errors.defects} />
      <SecondaryButton label="Agregar falta" onPress={() => setDefects((list) => [...list, { severity: 'Leve', description: '' }])} />
      <FieldLabel>Foto del informe (opcional)</FieldLabel>
      {photo ? <Image source={{ uri: photo.uri }} style={styles.thumb} accessibilityLabel="Foto seleccionada" /> : null}
      {!loading && !picking ? (
        <View style={styles.stack}>
          {Platform.OS !== 'web' ? <SecondaryButton label="Tomar foto" onPress={() => void choosePhoto(true)} /> : null}
          <SecondaryButton label="Elegir foto" onPress={() => void choosePhoto(false)} />
          {photo ? <SecondaryButton label="Quitar foto" onPress={() => setPhoto(undefined)} /> : null}
        </View>
      ) : null}
      <ErrorText message={errors.photo} />
      <ErrorText message={errors.save} />
      <PrimaryButton label="Guardar inspección" onPress={() => void submit()} loading={loading} disabled={picking} />
      {!loading && !picking ? <SecondaryButton label="Cancelar" onPress={onCancel} /> : null}
    </Card>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
      style={[styles.choice, selected && styles.selected]}>
      <Text style={styles.entry}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  title: { color: colors.ink, fontWeight: '800', fontSize: 18 },
  entry: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  text: { color: colors.ink, fontSize: 15 },
  hint: { color: colors.muted, fontSize: 14 },
  input: { minHeight: 45, borderColor: colors.line, borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, color: colors.ink, backgroundColor: colors.white },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line },
  selected: { backgroundColor: colors.highlight, borderColor: colors.primary },
  thumb: { width: 112, height: 86, borderRadius: radius.sm, backgroundColor: colors.background },
});
