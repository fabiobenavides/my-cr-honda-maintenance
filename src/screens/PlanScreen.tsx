import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OdometerCard } from '../components/OdometerCard';
import { Badge, Card, PrimaryButton, SecondaryButton } from '../components/ui';
import { useApp } from '../context/AppContext';
import { getPlan } from '../data/faco-honda';
import { HONDA_EXTRA_LABEL, hondaExtrasAtKm } from '../data/honda-manual';
import { inspectionMonthLabel, inspectionStatus } from '../lib/inspections';
import { marchamoCoverageYear, marchamoRecordForYear } from '../lib/marchamo';
import { costaRicaDay, formatDate, formatIsoDate, formatKm } from '../lib/format';
import {
  effectiveDueDate,
  pendingTasksFromHistory,
  selectedServiceInterval,
  vehicleSchedule,
  type TimeReminder,
} from '../lib/schedule';
import type { MainTabParamList, RootStackParamList } from '../navigation/types';
import { colors, spacing } from '../theme';
import { vehicleLabel } from '../types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Plan'>,
  NativeStackScreenProps<RootStackParamList>
>;

export default function PlanScreen({ navigation }: Props) {
  const { mileageVehicle: vehicle, history, updateService, inspections, marchamos, addOdometerReading } = useApp();
  const [inspectionNow] = useState(() => new Date());
  const [pendingError, setPendingError] = useState<string>();
  if (!vehicle) return null;

  const plan = getPlan(vehicle.brand, vehicle.dealerId);
  const { upcoming, reminders } = vehicleSchedule(vehicle, history, plan);
  const next = upcoming[0];
  const interval = selectedServiceInterval(history);
  const inspection = inspectionStatus(vehicle, inspections ?? [], inspectionNow);
  const marchamoYear = marchamoCoverageYear(costaRicaDay(inspectionNow));
  const marchamo = marchamoRecordForYear(marchamos ?? [], marchamoYear, vehicle.plate);
  const pendingTasks = plan ? pendingTasksFromHistory(history, plan, vehicle) : [];

  async function markPendingDone(recordId: string, taskId: string) {
    if (!plan) return;
    setPendingError(undefined);
    try {
      await updateService(recordId, (record) => ({
        completedTaskIds: [...new Set([...(record.completedTaskIds ?? []), taskId])],
      }));
    } catch {
      setPendingError('No pudimos guardar la tarea. Intentá de nuevo.');
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          {vehicle.photoUris?.[0] ? (
            <Image
              source={{ uri: vehicle.photoUris[0] }}
              style={styles.heroPhoto}
              accessibilityLabel="Foto del vehículo"
            />
          ) : null}
          <View style={styles.flex}>
            <Text style={styles.kicker}>{plan?.dealerFullName ?? 'Honda Costa Rica'}</Text>
            <Text style={styles.title}>{vehicleLabel(vehicle)}</Text>
            {vehicle.plate ? <Text style={styles.plate}>Placa {vehicle.plate}</Text> : null}
          </View>
          <Pressable onPress={() => navigation.navigate('Registrar', { edit: true })} style={styles.editBtn}>
            <Ionicons name="create-outline" size={18} color={colors.primary} />
            <Text style={styles.editLabel}>Editar</Text>
          </Pressable>
        </View>

        {vehicle.photoUris && vehicle.photoUris.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.photoStrip}
          >
            {vehicle.photoUris.map((uri, index) => (
              <Image
                key={`${uri}-${index}`}
                source={{ uri }}
                style={styles.stripPhoto}
                accessibilityLabel={`Foto ${index + 1} del vehículo`}
              />
            ))}
          </ScrollView>
        ) : null}

        <SecondaryButton label="Exportar / importar respaldo" onPress={() => navigation.navigate('Respaldo')} />
        <OdometerCard vehicle={vehicle} save={addOdometerReading} />

        <Card style={styles.card}>
          <Text style={styles.pendingTask}>Inspección vehicular · Costa Rica</Text>
          <Text style={styles.serviceDate}>
            {inspections == null ? 'Historial no disponible.'
              : inspection.followUp ? 'Inspección no aprobada: revisá el seguimiento.'
                : inspection.periodic?.official ? 'Vigencia anotada: ' + formatIsoDate(inspection.periodic.due)
                  : inspection.month == null ? 'Agregá tu placa para ver el mes de convocatoria.'
                    : 'Mes por placa: ' + inspectionMonthLabel(inspection.month) + '.'}
          </Text>
          <View style={{ marginTop: spacing.sm }}>
            <SecondaryButton label="Ver inspección vehicular" onPress={() => navigation.navigate('Inspeccion')} />
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.pendingTask}>Marchamo {marchamoYear}</Text>
          <Text style={styles.serviceDate}>
            {marchamos == null ? 'Historial no disponible.' : marchamo ? 'Pago registrado.' : 'Sin pago registrado.'}
          </Text>
          <View style={{ marginTop: spacing.sm }}>
            <SecondaryButton label="Ver marchamo" onPress={() => navigation.navigate('Marchamo')} />
          </View>
        </Card>

        {pendingTasks.length > 0 ? (
          <View style={styles.pendingSection}>
            <Text style={styles.sectionTitle}>Tareas pendientes</Text>
            <Text style={styles.sectionHint}>
              Puntos que no se hicieron en una revisión anterior. Marcálos cuando los completes.
            </Text>
            {pendingError ? <Text accessibilityRole="alert" style={styles.sectionHint}>{pendingError}</Text> : null}
            {pendingTasks.map((item) => (
              <Card key={`${item.recordId}-${item.task.id}`} style={styles.card}>
                <View style={styles.pendingRow}>
                  <View style={styles.flex}>
                    <Text style={styles.pendingTask}>{item.task.name}</Text>
                    <Text style={styles.pendingMeta}>
                      Revisión {item.serviceCode} · {formatKm(item.km)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void markPendingDone(item.recordId, item.task.id)}
                    style={({ pressed }) => [styles.markBtn, pressed && styles.markBtnPressed]}
                    hitSlop={6}
                  >
                    <Text style={styles.markLabel}>Hecha</Text>
                  </Pressable>
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        <View style={styles.pendingSection}>
          <Text style={styles.sectionTitle}>Recordatorios por tiempo</Text>
          <Text style={styles.sectionHint}>
            Según el manual de Honda, aunque no llegués al kilometraje: aceite cada 6 meses (programa riguroso)
            y líquido de frenos cada 3 años. Lo que ocurra primero.
          </Text>
          {reminders.map((reminder) => (
            <TimeReminderCard key={reminder.rule.id} reminder={reminder} />
          ))}
        </View>

        <Text style={styles.sectionTitle}>Próximas revisiones</Text>
        <Text style={styles.sectionHint}>
          {interval != null
            ? `Intervalo elegido: ${formatKm(interval)} desde la última revisión. Los hitos B, radiador y extras aplicables del manual pueden adelantar una revisión.`
            : 'Revisión A cada 5.000 km. La B, cada 20.000 km, reemplaza a la A.'}
          {' '}Cada 80.000 km la B incluye cambio de líquido de radiador. Si por tiempo toca antes, se muestra esa fecha.
        </Text>

        {upcoming.length === 0 ? (
          <Card>
            <Text style={styles.empty}>No hay revisiones pendientes en el plan.</Text>
          </Card>
        ) : (
          upcoming.map((service) => {
            const extras = hondaExtrasAtKm(service.km, vehicle);
            const dueDate = effectiveDueDate(service);
            const byTime = Boolean(service.timeDueDate && dueDate === service.timeDueDate);
            return (
            <Pressable
              key={service.km}
              onPress={() =>
                navigation.navigate('Detalle', {
                  km: service.km,
                  code: service.code,
                  includesRadiator: service.includesRadiator,
                  estimatedDate: dueDate?.toISOString() ?? null,
                })
              }
            >
              <Card highlighted={service.isNext} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.flex}>
                    <Text style={styles.serviceName}>
                      Revisión {service.code} · {formatKm(service.km)}
                    </Text>
                    <Text style={styles.serviceDate}>
                      {service.estimatedDate
                        ? service.km <= vehicle.currentKm
                          ? `Vencida o pendiente · ${formatDate(service.estimatedDate)}`
                          : `Fecha estimada: ${formatDate(service.estimatedDate)}`
                        : 'Sin fecha estimada'}
                    </Text>
                    {byTime && service.timeDueDate ? (
                      <Text style={styles.timeDue}>
                        {reminders.some((reminder) =>
                          service.timeRuleIds?.includes(reminder.rule.id) && reminder.status === 'vencido'
                        )
                          ? 'Por tiempo ya venció: '
                          : 'Por tiempo toca antes: '}
                        {formatDate(service.timeDueDate)} (
                        {service.timeRuleIds?.map(timeRuleLabel).join(' y ')})
                      </Text>
                    ) : null}
                  </View>
                  {service.isNext ? <Badge label="Siguiente" tone="red" /> : <Badge label={service.code} />}
                </View>
                {service.includesRadiator ? (
                  <Text style={styles.radiator}>Incluye cambio de líquido de radiador.</Text>
                ) : null}
                {extras.length > 0 ? (
                  <Text style={styles.extra}>
                    {HONDA_EXTRA_LABEL}: {extras.map((item) => item.name.toLowerCase()).join(', ')}.
                  </Text>
                ) : null}
                <Text style={styles.link}>Ver detalle →</Text>
              </Card>
            </Pressable>
            );
          })
        )}

        {next ? (
          <View style={styles.actions}>
            <PrimaryButton
              label="Registrar esta revisión como hecha"
              onPress={() =>
                navigation.navigate('RegistrarServicio', {
                  prefillKm: next.km,
                  prefillCode: next.code,
                  includesRadiator: next.includesRadiator,
                })
              }
            />
            <View style={{ height: 10 }} />
            <SecondaryButton label="Ver historial" onPress={() => navigation.navigate('Historial')} />
            <View style={{ height: 10 }} />
            <SecondaryButton
              label="Registrar arreglo independiente"
              onPress={() => navigation.navigate('RegistrarArreglo')}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function timeRuleLabel(id: TimeReminder['rule']['id']): string {
  return id === 'aceite-motor' ? 'aceite, 6 meses' : 'líquido de frenos, 3 años';
}

function TimeReminderCard({ reminder }: { reminder: TimeReminder }) {
  const badge =
    reminder.status === 'vencido'
      ? <Badge label="Vencido" tone="red" />
      : reminder.status === 'pronto'
        ? <Badge label="Pronto" tone="red" />
        : <Badge label="Al día" tone="green" />;
  const main =
    reminder.dueBy === 'km' && reminder.kmDueDate && reminder.kmDueKm != null
      ? `Toca antes por km, en la revisión de ${formatKm(reminder.kmDueKm)} (~${formatDate(reminder.kmDueDate)}). Por tiempo vencería el ${formatDate(reminder.dueDate)}.`
      : reminder.status === 'vencido'
        ? `Venció por tiempo el ${formatDate(reminder.dueDate)}`
        : `Vence por tiempo el ${formatDate(reminder.dueDate)}`;
  const since = reminder.lastDoneDate
    ? `Último: ${formatDate(reminder.lastDoneDate)}`
    : `Sin registro todavía; se cuenta desde el ${formatDate(reminder.baseDate)}`;
  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.flex}>
          <Text style={styles.pendingTask}>{reminder.rule.name}</Text>
          <Text style={styles.serviceDate}>{main}</Text>
          <Text style={styles.pendingMeta}>{since}</Text>
          <Text style={styles.source}>{reminder.rule.source}</Text>
        </View>
        {badge}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 40 },
  headerRow: { flexDirection: 'row', gap: 12, marginBottom: spacing.lg, alignItems: 'flex-start' },
  flex: { flex: 1 },
  kicker: {
    color: colors.primary,
    fontWeight: '800',
    fontSize: 11,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  plate: { color: colors.ink, marginTop: 4, fontSize: 15, fontWeight: '700' },
  meta: { color: colors.muted, marginTop: 4, fontSize: 14 },
  heroPhoto: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: colors.line,
  },
  photoStrip: { gap: 8, marginBottom: spacing.lg },
  stripPhoto: {
    width: 72,
    height: 56,
    borderRadius: 8,
    backgroundColor: colors.line,
  },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  editLabel: { color: colors.primary, fontWeight: '700' },
  pendingSection: { marginBottom: spacing.lg },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginBottom: 6 },
  sectionHint: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: spacing.md },
  card: { marginBottom: spacing.sm },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pendingTask: { fontSize: 15, fontWeight: '700', color: colors.ink },
  pendingMeta: { color: colors.muted, marginTop: 4, fontSize: 13 },
  markBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  markBtnPressed: { opacity: 0.85 },
  markLabel: { color: colors.white, fontWeight: '700', fontSize: 13 },
  cardHeader: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  serviceName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  serviceDate: { color: colors.muted, marginTop: 4, fontSize: 13 },
  radiator: { marginTop: 8, color: colors.primaryDark, fontSize: 13, fontWeight: '600' },
  timeDue: { marginTop: 4, color: colors.warningText, fontSize: 13, fontWeight: '700' },
  extra: { marginTop: 8, color: colors.ink, fontSize: 13, fontStyle: 'italic' },
  source: { marginTop: 6, color: colors.muted, fontSize: 12, lineHeight: 17 },
  link: { marginTop: 10, color: colors.primary, fontWeight: '700' },
  empty: { color: colors.muted },
  actions: { marginTop: spacing.md },
});
