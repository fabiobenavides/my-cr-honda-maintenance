import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import { ErrorText, FieldLabel, PrimaryButton, SecondaryButton } from '../components/ui';
import { useApp } from '../context/AppContext';
import { FACO_HONDA_PLAN, getPlan, groupTasksByArea, tasksForService } from '../data/faco-honda';
import { confirm } from '../lib/confirm';
import { formatKm, isoToDisplay, parseFlexibleDate, toIsoDate } from '../lib/format';
import {
  MAX_SERVICE_PHOTOS,
  deleteServicePhoto,
  persistServicePhoto,
} from '../lib/photos';
import { INTERVAL_A_KM, nextPlannedVisit, serviceAtKm, validServiceInterval } from '../lib/schedule';
import { saveServiceWithDraftPhotos, type ServicePhotoDraft } from '../lib/service-photo-draft';
import type { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import type { ServiceRecord } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'RegistrarServicio'>;

export default function RegistrarServicioScreen(props: Props) {
  const { history } = useApp();
  const serviceId = props.route.params?.serviceId;
  const existing = serviceId ? history.find((record) => record.id === serviceId) : undefined;
  if (serviceId && !existing) {
    return (
      <View style={styles.content}>
        <ErrorText message="Esta revisión ya no está en el historial." />
        <SecondaryButton label="Volver" onPress={() => props.navigation.goBack()} />
      </View>
    );
  }
  return <ServiceForm key={serviceId ?? 'new'} {...props} existing={existing} />;
}

function ServiceForm({ navigation, route, existing }: Props & { existing?: ServiceRecord }) {
  const { vehicle, addService, updateService, saveVehicleData } = useApp();
  const editing = existing != null;
  const prefillKm = route.params?.prefillKm;
  const prefillCode = route.params?.prefillCode;
  const prefillRadiator = route.params?.includesRadiator;
  const plan = (vehicle && getPlan(vehicle.brand, vehicle.dealerId)) || FACO_HONDA_PLAN;

  const [date, setDate] = useState(isoToDisplay(existing?.date ?? toIsoDate(new Date())));
  const [km, setKm] = useState(String(existing?.km ?? prefillKm ?? vehicle?.currentKm ?? ''));
  const initialInterval = existing?.nextIntervalKm ?? INTERVAL_A_KM;
  const [intervalChoice, setIntervalChoice] = useState<'5000' | '10000' | 'custom'>(
    initialInterval === 5000 ? '5000' : initialInterval === 10000 ? '10000' : 'custom',
  );
  const [customInterval, setCustomInterval] = useState(String(initialInterval));
  const [intervalEdited, setIntervalEdited] = useState(false);
  const intervalKm = intervalChoice === 'custom' && !/^\d+$/.test(customInterval.trim())
    ? NaN : Number(intervalChoice === 'custom' ? customInterval.trim() : intervalChoice);
  const [workshop, setWorkshop] = useState(existing?.workshop ?? 'FACO');
  const [cost, setCost] = useState(existing ? String(existing.cost) : '');
  const [photos, setPhotos] = useState<ServicePhotoDraft[]>(() =>
    (existing?.photoUris ?? []).map((uri) => ({ kind: 'saved', uri })),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [leaveAfterSave, setLeaveAfterSave] = useState(false);
  const busy = useRef(false);
  const [checklistEdited, setChecklistEdited] = useState(false);
  // Older records with no checklist represent all tasks for the original review.
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string> | null>(() =>
    existing
      ? new Set(existing.completedTaskIds ?? tasksForService(plan, existing.serviceCode, existing.km, vehicle, existing.includesRadiator).map((task) => task.id))
      : null,
  );
  const locked = saving || picking || saved;

  usePreventRemove(saving, () => {});
  useEffect(() => {
    if (leaveAfterSave && !saving && navigation.isFocused()) navigation.goBack();
  }, [leaveAfterSave, saving, navigation]);

  const parsedKmForTasks = Number(String(km).replace(/,/g, ''));
  const serviceKm = Number.isFinite(parsedKmForTasks) && parsedKmForTasks > 0 ? Math.round(parsedKmForTasks) : 0;
  const preview = km.trim() !== '' && Number.isFinite(parsedKmForTasks) && parsedKmForTasks >= 0 && validServiceInterval(intervalKm)
    ? nextPlannedVisit(serviceKm, intervalKm, plan, vehicle)
    : null;
  const inferred = serviceKm > 0 ? serviceAtKm(serviceKm, plan) : null;
  const serviceCode = existing?.serviceCode ?? (prefillCode === 'B' || inferred?.code === 'B' ? 'B' : prefillCode ?? inferred?.code ?? 'A');
  const includesRadiator = existing?.includesRadiator ?? Boolean(prefillRadiator || inferred?.includesRadiator);
  const tasks = serviceKm > 0 ? tasksForService(plan, serviceCode, serviceKm, vehicle, includesRadiator) : [];
  const allTaskIds = tasks.map(task => task.id);
  const effectiveSelected = new Set(allTaskIds.filter(id => selectedTaskIds == null || selectedTaskIds.has(id)));
  const grouped = groupTasksByArea(tasks);
  const remainingPhotos = Math.max(0, MAX_SERVICE_PHOTOS - photos.length);

  function toggleTask(taskId: string) {
    const next = new Set(selectedTaskIds ?? allTaskIds);
    if (next.has(taskId)) next.delete(taskId);
    else next.add(taskId);
    setSelectedTaskIds(next);
    setChecklistEdited(true);
  }

  async function addPhotos(source: 'library' | 'camera') {
    if (remainingPhotos <= 0 || busy.current || saved) return;
    busy.current = true;
    setPicking(true);
    setErrors((current) => {
      const next = { ...current };
      delete next.photos;
      return next;
    });

    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setErrors((current) => ({
            ...current,
            photos:
              'No pudimos acceder a la cámara. Revisá los permisos de la app e intentá de nuevo.',
          }));
          return;
        }
        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.8,
        });
        if (result.canceled || !result.assets?.[0]) return;
        const { uri, mimeType } = result.assets[0];
        setPhotos((current) => [...current, { kind: 'picked' as const, uri, mimeType }].slice(0, MAX_SERVICE_PHOTOS));
        return;
      }

      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setErrors((current) => ({
          ...current,
          photos: 'No pudimos acceder a tus fotos. Revisá los permisos de la app e intentá de nuevo.',
        }));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsMultipleSelection: remainingPhotos > 1,
        selectionLimit: remainingPhotos,
      });
      if (result.canceled || !result.assets?.length) return;
      const picked = result.assets.map(({ uri, mimeType }) => ({ kind: 'picked' as const, uri, mimeType }));
      setPhotos((current) => [...current, ...picked].slice(0, MAX_SERVICE_PHOTOS));
    } catch {
      setErrors((current) => ({
        ...current,
        photos: 'No pudimos agregar la foto. Intentá de nuevo.',
      }));
    } finally {
      busy.current = false;
      setPicking(false);
    }
  }

  async function removePhoto(photo: ServicePhotoDraft) {
    const ok = await confirm('Quitar foto', '¿Querés quitar esta foto del servicio?', {
      cancelText: 'Cancelar',
      confirmText: 'Quitar',
      destructive: true,
    });
    if (!ok) return;
    setPhotos((current) => current.filter((item) => item !== photo));
  }

  async function onSubmit() {
    if (busy.current || saved) return;
    const nextErrors: Record<string, string> = {};
    const isoDate = parseFlexibleDate(date);
    if (!isoDate) nextErrors.date = 'Usá el formato DD/MM/AAAA.';
    const parsedKm = Number(String(km).replace(/,/g, ''));
    if (km.trim() === '' || !Number.isFinite(parsedKm) || parsedKm < 0) {
      nextErrors.km = 'Ingresá el kilometraje del servicio.';
    }
    if (!validServiceInterval(intervalKm)) nextErrors.interval = 'Ingresá un intervalo entero de 1 a 100.000 km.';
    if (!workshop.trim() && (!existing || workshop !== existing.workshop)) {
      nextErrors.workshop = 'Indicá el taller.';
    }
    const parsedCost = Number(String(cost).replace(/,/g, ''));
    if (cost.trim() === '' || !Number.isFinite(parsedCost) || parsedCost < 0) {
      nextErrors.cost = 'Ingresá el costo en colones (0 si no lo tenés).';
    }
    if (tasks.length > 0 && effectiveSelected.size === 0 && (!editing || checklistEdited)) {
      nextErrors.tasks = 'Seleccioná al menos un punto realizado.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const correctedKm = Math.round(parsedKm);
    const completedTaskIds = existing
      ? !checklistEdited && correctedKm === existing.km
        ? existing.completedTaskIds
        : [...(selectedTaskIds ?? [])]
      : [...effectiveSelected];

    busy.current = true;
    setSaving(true);
    try {
      await saveServiceWithDraftPhotos(photos, persistServicePhoto, deleteServicePhoto, async (photoUris) => {
        const fields = {
          date: isoDate!,
          km: correctedKm,
          workshop: workshop.trim(),
          cost: parsedCost,
          serviceCode,
          includesRadiator: existing ? existing.includesRadiator : includesRadiator,
          completedTaskIds,
          // Editing unrelated fields of a legacy record keeps its original schedule.
          nextIntervalKm: !editing || intervalEdited ? intervalKm : existing?.nextIntervalKm,
          photoUris,
        };
        if (existing) {
          await updateService(existing.id, fields);
        } else {
          await addService({ ...fields, id: `${Date.now()}` });
        }
      });
      setSaved(true);

      // Editing a past reading does not change the vehicle's current odometer.
      if (!editing && vehicle && correctedKm > vehicle.currentKm) {
        try {
          await saveVehicleData({
            ...vehicle,
            currentKm: correctedKm,
            updatedAt: new Date().toISOString(),
          });
        } catch {
          setErrors({ save: 'La revisión se guardó, pero no pudimos actualizar el kilometraje actual del carro.' });
          return;
        }
      }
      setLeaveAfterSave(true);
    } catch {
      setErrors({ save: 'No pudimos guardar la revisión. Intentá de nuevo.' });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.lead}>
          {editing
            ? 'Corregí esta revisión guardada. El kilometraje actual del carro se mantiene.'
            : 'Anotá la revisión hecha. Si el kilometraje es mayor al actual del carro, lo actualizamos.'}
        </Text>

        <FieldLabel>Fecha</FieldLabel>
        <TextInput
          value={date}
          editable={!locked}
          onChangeText={setDate}
          placeholder="DD/MM/AAAA"
          placeholderTextColor={colors.muted}
          style={styles.input}
          keyboardType="numbers-and-punctuation"
        />
        <ErrorText message={errors.date} />

        <FieldLabel>Kilometraje</FieldLabel>
        <TextInput
          value={km}
          editable={!locked}
          onChangeText={(value) => {
            setKm(value);
            if (!editing) setSelectedTaskIds(null);
          }}
          placeholder="Kilómetros al momento del servicio"
          placeholderTextColor={colors.muted}
          style={styles.input}
          keyboardType="number-pad"
        />
        <ErrorText message={errors.km} />

        <FieldLabel>Intervalo para la siguiente revisión</FieldLabel>
        <View style={styles.photoActions}>
          {([{ value: '5000', label: '5.000 km' }, { value: '10000', label: '10.000 km' }, { value: 'custom', label: 'Otro' }] as const).map(option => (
            <Pressable
              key={option.value}
              disabled={locked}
              accessibilityRole="radio"
              aria-checked={intervalChoice === option.value}
              accessibilityState={{ checked: intervalChoice === option.value, disabled: locked }}
              onPress={() => { setIntervalChoice(option.value); setIntervalEdited(true); }}
              style={[styles.intervalBtn, intervalChoice === option.value && styles.intervalSelected]}
            >
              <Text style={[styles.intervalLabel, intervalChoice === option.value && styles.intervalSelectedLabel]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
        {intervalChoice === 'custom' ? (
          <TextInput
            value={customInterval}
            editable={!locked}
            onChangeText={value => { setCustomInterval(value); setIntervalEdited(true); }}
            placeholder="Kilómetros (ej. 7500)"
            accessibilityLabel="Intervalo personalizado en kilómetros"
            placeholderTextColor={colors.muted}
            style={styles.input}
            keyboardType="number-pad"
          />
        ) : null}
        {preview && (!editing || intervalEdited || existing?.nextIntervalKm != null) ? (
          <Text style={styles.hint}>
            Próxima revisión {preview.code}: {formatKm(preview.km)}{preview.includesRadiator ? ' · incluye radiador' : ''}.
            {preview.km < serviceKm + intervalKm ? ` El intervalo elegido llega a ${formatKm(serviceKm + intervalKm)}, pero antes corresponde un hito del plan o manual.` : ''}
          </Text>
        ) : null}
        <Text style={styles.hint}>El intervalo se cuenta desde el kilometraje de esta revisión. Se respetan los hitos especiales y los avisos por tiempo.{editing ? ' Solo la última revisión por kilometraje determina el plan.' : ''}</Text>
        <ErrorText message={errors.interval} />

        <FieldLabel>Taller</FieldLabel>
        <TextInput
          value={workshop}
          editable={!locked}
          onChangeText={setWorkshop}
          placeholder="FACO u otro taller"
          placeholderTextColor={colors.muted}
          style={styles.input}
        />
        <ErrorText message={errors.workshop} />

        <FieldLabel>Costo (₡)</FieldLabel>
        <TextInput
          value={cost}
          editable={!locked}
          onChangeText={setCost}
          placeholder="Por ejemplo, 45000"
          placeholderTextColor={colors.muted}
          style={styles.input}
          keyboardType="number-pad"
        />
        <ErrorText message={errors.cost} />

        <FieldLabel>Fotos del servicio</FieldLabel>
        <Text style={styles.hint}>
          Opcional. Hasta {MAX_SERVICE_PHOTOS} fotos: la factura, un escaneo o el resultado de una prueba.
        </Text>
        {photos.length > 0 ? (
          <View style={styles.photoRow}>
            {photos.map((photo, index) => (
              <View key={`${photo.uri}-${index}`} style={styles.thumbWrap}>
                <Image
                  source={{ uri: photo.uri }}
                  style={styles.thumb}
                  accessibilityLabel={`Foto ${index + 1} del servicio`}
                />
                <Pressable
                  onPress={() => void removePhoto(photo)}
                  disabled={locked}
                  style={styles.removeThumb}
                  accessibilityLabel="Quitar foto"
                  hitSlop={6}
                >
                  <Ionicons name="close" size={14} color={colors.white} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        {remainingPhotos > 0 ? (
          <View style={styles.photoActions}>
            <Pressable
              onPress={() => void addPhotos('library')}
              disabled={locked}
              style={({ pressed }) => [styles.photoBtn, pressed && styles.photoBtnPressed]}
              accessibilityLabel="Agregar foto desde la galería"
            >
              <Ionicons name="images-outline" size={18} color={colors.primary} />
              <Text style={styles.photoBtnLabel}>Galería</Text>
            </Pressable>
            <Pressable
              onPress={() => void addPhotos('camera')}
              disabled={locked}
              style={({ pressed }) => [styles.photoBtn, pressed && styles.photoBtnPressed]}
              accessibilityLabel="Tomar foto con la cámara"
            >
              <Ionicons name="camera-outline" size={18} color={colors.primary} />
              <Text style={styles.photoBtnLabel}>Cámara</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.hint}>Ya agregaste el máximo de {MAX_SERVICE_PHOTOS} fotos.</Text>
        )}
        <ErrorText message={errors.photos} />

        {tasks.length > 0 ? (
          <View style={styles.checklist}>
            <Text style={styles.checklistTitle}>
              Puntos realizados · Revisión {serviceCode}
            </Text>
            <Text style={styles.checklistHint}>
              {editing
                ? 'Marcá solo lo que se hizo en esta revisión. Lo demás queda pendiente.'
                : 'Todos vienen marcados. Desmarcá lo que el taller no hizo; eso seguirá como pendiente.'}
            </Text>
            {grouped.map((group) => (
              <View key={group.area} style={styles.group}>
                <Text style={styles.groupTitle}>{group.area}</Text>
                {group.tasks.map((task) => {
                  const checked = effectiveSelected.has(task.id);
                  return (
                    <Pressable
                      key={task.id}
                      onPress={() => toggleTask(task.id)}
                      disabled={locked}
                      style={({ pressed }) => [styles.taskRow, pressed && styles.taskPressed]}
                      accessibilityRole="checkbox"
                      accessibilityLabel={task.name}
                      aria-checked={checked}
                      accessibilityState={{ checked }}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={checked ? colors.primary : colors.muted}
                      />
                      <Text style={[styles.taskName, !checked && styles.taskNameOff]}>{task.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
            <ErrorText message={errors.tasks} />
          </View>
        ) : null}

        <View style={styles.footer}>
          <ErrorText message={errors.save} />
          {saved && errors.save ? (
            <SecondaryButton label="Volver al historial" onPress={() => navigation.goBack()} />
          ) : (
            <PrimaryButton
              label={editing ? 'Guardar cambios' : 'Guardar en el historial'}
              onPress={onSubmit}
              loading={saving}
              disabled={picking || saved}
            />
          )}
          {editing && !locked ? (
            <SecondaryButton label="Cancelar" onPress={() => navigation.goBack()} />
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 40 },
  lead: { color: colors.muted, marginBottom: spacing.lg, lineHeight: 22, fontSize: 15 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 4,
  },
  hint: { color: colors.muted, fontSize: 13, marginTop: 4, marginBottom: 8 },
  photoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: spacing.sm,
  },
  thumbWrap: { width: 84, height: 84 },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    backgroundColor: colors.line,
  },
  removeThumb: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoActions: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  photoBtn: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  intervalBtn: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: colors.card },
  intervalSelected: { borderColor: colors.primary, backgroundColor: colors.highlight },
  intervalLabel: { color: colors.ink, fontWeight: '600', textAlign: 'center' },
  intervalSelectedLabel: { color: colors.primary, fontWeight: '800' },
  photoBtnPressed: { opacity: 0.85 },
  photoBtnLabel: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  checklist: { marginTop: spacing.lg },
  checklistTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  checklistHint: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4, marginBottom: spacing.sm },
  group: { marginTop: spacing.sm },
  groupTitle: { fontSize: 13, fontWeight: '800', color: colors.muted, marginBottom: 4, textTransform: 'uppercase' },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  taskPressed: { opacity: 0.7 },
  taskName: { flex: 1, fontSize: 15, color: colors.ink, lineHeight: 22 },
  taskNameOff: { color: colors.muted },
  footer: { marginTop: spacing.lg, gap: spacing.sm },
});
