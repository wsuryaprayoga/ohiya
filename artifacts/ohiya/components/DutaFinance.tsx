import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useQueryClient } from '@tanstack/react-query';
import { useDutaFinanceAction, useGetDutaFinance, type DutaFinanceInput } from '@workspace/api-client-react';
import { fonts, palette } from '@/constants/colors';
import { useAppIdentity } from '@/context/AppIdentityContext';
import { apiMessage } from '@/context/FamilyContext';
import {
  createDemoFinance, demoFinanceReduce, EXAMPLE_BANKS, Finance, maskAccount, MIN_WITHDRAW_IDR, rp, validateWithdrawal,
} from '@/lib/finance';
import { Press, PrimaryButton, Sheet, T } from './ui';

const DEMO_KEY = 'ohiya:demo:finance:v1';
const fmt = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const STATUS: Record<Finance['withdrawals'][number]['status'], { label: string; color: string; bg: string }> = {
  processing: { label: 'Diproses', color: palette.blueDeep, bg: palette.mist },
  succeeded: { label: 'Berhasil (simulasi)', color: palette.success, bg: '#e8f7ea' },
  failed: { label: 'Gagal (simulasi)', color: palette.danger, bg: palette.dangerSoft },
};

function useFinance() {
  const { userId, isDemo, isSignedIn } = useAppIdentity();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['duta', userId, 'finance'] as const, [userId]);
  const query = useGetDutaFinance({ query: { queryKey, enabled: Boolean(!isDemo && isSignedIn && userId), retry: 1 } });
  const mutation = useDutaFinanceAction();
  const [demo, setDemo] = useState<Finance | null>(null);
  const demoRef = useRef<Finance | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (!isDemo) return;
    const set = (f: Finance) => { demoRef.current = f; setDemo(f); };
    AsyncStorage.getItem(DEMO_KEY)
      .then((raw) => set(raw ? (JSON.parse(raw) as Finance) : createDemoFinance()))
      .catch(() => set(createDemoFinance()));
  }, [isDemo]);

  const run = useCallback(async (input: DutaFinanceInput): Promise<string | null> => {
    if (isDemo) {
      const step = async (): Promise<string | null> => {
        const cur = demoRef.current;
        if (!cur) return 'Data contoh belum siap.';
        const res = demoFinanceReduce(cur, input);
        if (res.error) return res.error;
        try {
          await AsyncStorage.setItem(DEMO_KEY, JSON.stringify(res.finance));
        } catch {
          return 'Gagal menyimpan data contoh di perangkat. Coba lagi.';
        }
        demoRef.current = res.finance;
        setDemo(res.finance);
        return null;
      };
      const p = queue.current.then(step, step);
      queue.current = p;
      return p;
    }
    try {
      const next = await mutation.mutateAsync({ data: input });
      queryClient.setQueryData(queryKey, next);
      return null;
    } catch (e) {
      return apiMessage(e, 'Permintaan gagal terkirim. Periksa koneksi lalu coba lagi.');
    }
  }, [isDemo, mutation.mutateAsync, queryClient, queryKey]);

  return {
    isDemo,
    finance: (isDemo ? demo : query.data) as Finance | null | undefined,
    loading: isDemo ? !demo : query.isLoading,
    error: !isDemo && query.isError ? apiMessage(query.error, 'Rincian belum bisa dimuat.') : null,
    refetch: () => { if (!isDemo) void query.refetch(); },
    run,
    busy: mutation.isPending,
  };
}

function StateBlock({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry: () => void }) {
  if (loading) return <View style={styles.center}><ActivityIndicator color={palette.blue} /><T style={styles.muted}>Memuat rincian...</T></View>;
  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: palette.dangerSoft, borderRadius: 16 }]}>
        <T style={{ color: palette.danger, fontSize: 13, textAlign: 'center' }}>{error}</T>
        <Press testID="finance-retry" onPress={onRetry} style={styles.pill}><T w="medium" style={{ color: palette.white, fontSize: 13 }}>Coba lagi</T></Press>
      </View>
    );
  }
  return null;
}

export function DutaFinanceButtons() {
  const [open, setOpen] = useState<null | 'commission' | 'withdraw'>(null);
  return (
    <>
      <View style={styles.iconRow}>
        <Press testID="duta-commission-detail" accessibilityLabel="Rincian komisi" onPress={() => setOpen('commission')} style={styles.iconBtn}>
          <Feather name="list" size={16} color={palette.blueDeep} />
          <T w="medium" style={styles.iconText}>Rincian</T>
        </Press>
        <Press testID="duta-withdraw" accessibilityLabel="Tarik saldo simulasi" onPress={() => setOpen('withdraw')} style={styles.iconBtn}>
          <Feather name="download" size={16} color={palette.blueDeep} />
          <T w="medium" style={styles.iconText}>Tarik</T>
        </Press>
      </View>
      {open ? <FinanceSheet mode={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function FinanceSheet({ mode, onClose }: { mode: 'commission' | 'withdraw'; onClose: () => void }) {
  const f = useFinance();
  return (
    <Sheet visible onClose={onClose} title={mode === 'commission' ? 'Rincian Komisi' : 'Tarik Saldo Simulasi'}>
      <ScrollView style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.simNote}>
          <Feather name="info" size={14} color={palette.blueDeep} />
          <T style={{ flex: 1, fontSize: 12, color: palette.blueDeep, lineHeight: 17 }}>
            {f.isDemo ? 'Data contoh APK demo. Bukan saldo nyata dan tidak ada transfer uang.' : 'Simulasi. Tidak ada uang yang dipindahkan dan tidak ada rekening nyata yang dibutuhkan.'}
          </T>
        </View>
        <StateBlock loading={f.loading} error={f.error} onRetry={f.refetch} />
        {f.finance ? (mode === 'commission' ? <Commissions finance={f.finance} /> : <Withdraw finance={f.finance} run={f.run} busy={f.busy} isDemo={f.isDemo} />) : null}
      </ScrollView>
    </Sheet>
  );
}

function Commissions({ finance }: { finance: Finance }) {
  const l1 = finance.commissions.filter((c) => c.level === 1).reduce((s, c) => s + c.amountIdr, 0);
  const l2 = finance.totalIdr - l1;
  return (
    <View>
      <View style={styles.summary}>
        <T style={styles.muted}>Total komisi simulasi</T>
        <T w="semibold" style={{ fontSize: 28, color: palette.navy }}>{rp(finance.totalIdr)}</T>
        <T style={styles.muted}>Level 1 {rp(l1)} · Level 2 {rp(l2)}</T>
      </View>
      {finance.commissions.length === 0 ? (
        <T style={[styles.muted, { textAlign: 'center', marginVertical: 20 }]}>Belum ada komisi. Komisi muncul saat rekrut aktif berlangganan.</T>
      ) : finance.commissions.map((c) => (
        <View key={c.id} style={styles.row}>
          <View style={[styles.badge, c.level === 2 && { backgroundColor: palette.paleBlue }]}>
            <T w="medium" style={{ fontSize: 11, color: palette.blueDeep }}>L{c.level}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 14, color: palette.ink }} numberOfLines={1}>{c.source}</T>
            <T style={styles.small}>{fmt(c.earnedAt)} · Periode {c.period}</T>
          </View>
          <T w="medium" style={{ fontSize: 15, color: palette.navy }}>{rp(c.amountIdr)}</T>
        </View>
      ))}
    </View>
  );
}

function Withdraw({ finance, run, busy, isDemo }: { finance: Finance; run: (i: DutaFinanceInput) => Promise<string | null>; busy: boolean; isDemo: boolean }) {
  const [amount, setAmount] = useState('');
  const [bank, setBank] = useState(EXAMPLE_BANKS[0]);
  const [last4, setLast4] = useState('');
  const [ack, setAck] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [requestId, setRequestId] = useState(() => Crypto.randomUUID());
  const amountNum = Number(amount || '0');
  const err = validateWithdrawal(amountNum, finance.availableIdr, bank, last4);

  const submit = async () => {
    if (err || !ack || busy) return;
    const e = await run({ action: 'request', simulationAcknowledged: true, requestId, amountIdr: amountNum, bank, accountLast4: last4 });
    if (e) { setMsg({ text: e, ok: false }); return; }
    setMsg({ text: `Pengajuan ${rp(amountNum)} sedang diproses (simulasi).`, ok: true });
    setAmount(''); setLast4(''); setAck(false); setRequestId(Crypto.randomUUID());
  };
  const resolve = async (id: string, action: 'succeed' | 'fail') => {
    const e = await run({ action, simulationAcknowledged: true, withdrawalId: id });
    setMsg(e ? { text: e, ok: false } : { text: action === 'succeed' ? 'Status diubah: berhasil (simulasi).' : 'Status diubah: gagal (simulasi). Saldo dikembalikan.', ok: true });
  };

  return (
    <View>
      <View style={styles.balanceRow}>
        {[['Tersedia', finance.availableIdr], ['Diproses', finance.reservedIdr], ['Ditarik', finance.withdrawnIdr]].map(([l, v]) => (
          <View key={l as string} style={styles.balance}>
            <T style={styles.small}>{l as string}</T>
            <T w="medium" style={{ fontSize: 15, color: palette.navy }}>{rp(v as number)}</T>
          </View>
        ))}
      </View>

      {finance.availableIdr < MIN_WITHDRAW_IDR ? (
        <View style={styles.emptyBox}>
          <Feather name="inbox" size={22} color={palette.slate} />
          <T style={[styles.muted, { textAlign: 'center' }]}>
            {finance.totalIdr === 0 ? 'Belum ada komisi untuk ditarik.' : 'Saldo tersedia belum mencapai minimal Rp1.000.'}
          </T>
        </View>
      ) : (
        <View style={styles.form}>
          <T style={styles.label}>Nominal (min Rp1.000)</T>
          <TextInput testID="withdraw-amount" value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9]/g, '').slice(0, 9))} keyboardType="number-pad" placeholder={`Maks ${rp(finance.availableIdr)}`} placeholderTextColor="#a9b4bf" style={styles.input} />
          <Press onPress={() => setAmount(String(finance.availableIdr))} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
            <T style={{ color: palette.blue, fontSize: 12 }}>Pakai semua saldo</T>
          </Press>
          <T style={styles.label}>Bank contoh</T>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {EXAMPLE_BANKS.map((b) => (
              <Press key={b} haptics="select" onPress={() => setBank(b)} style={[styles.chip, bank === b && styles.chipOn]}>
                <T style={{ fontSize: 12, color: bank === b ? palette.white : palette.navy }}>{b}</T>
              </Press>
            ))}
          </View>
          <T style={styles.label}>4 digit contoh (bukan nomor rekening asli)</T>
          <TextInput testID="withdraw-last4" value={last4} onChangeText={(v) => setLast4(v.replace(/[^0-9]/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="Contoh 1234" placeholderTextColor="#a9b4bf" style={[styles.input, { width: 140 }]} maxLength={4} />
          <Press testID="withdraw-ack" accessibilityRole="checkbox" accessibilityState={{ checked: ack }} onPress={() => setAck(!ack)} style={styles.ack}>
            <View style={[styles.box, ack && { backgroundColor: palette.blue, borderColor: palette.blue }]}>{ack ? <Feather name="check" size={13} color={palette.white} /> : null}</View>
            <T style={{ flex: 1, fontSize: 12, color: palette.gray, lineHeight: 17 }}>Saya paham ini simulasi: tidak ada uang yang dikirim ke rekening mana pun.</T>
          </Press>
          {amount && err ? <T style={{ color: palette.danger, fontSize: 12, marginTop: 6 }}>{err}</T> : null}
          <PrimaryButton testID="withdraw-submit" label={busy ? 'Mengirim...' : 'Ajukan penarikan simulasi'} onPress={submit} disabled={!!err || !ack || busy} style={{ marginTop: 12 }} />
        </View>
      )}
      {msg ? <T accessibilityRole="alert" style={{ fontSize: 13, marginTop: 10, color: msg.ok ? palette.success : palette.danger }}>{msg.text}</T> : null}

      <T w="medium" style={{ fontSize: 16, color: palette.ink, marginTop: 20, marginBottom: 6 }}>Riwayat penarikan</T>
      {finance.withdrawals.length === 0 ? (
        <T style={[styles.muted, { marginVertical: 12 }]}>Belum ada penarikan.</T>
      ) : finance.withdrawals.map((w) => {
        const st = STATUS[w.status];
        return (
          <View key={w.id} style={styles.wRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <T w="medium" style={{ fontSize: 15, color: palette.navy }}>{rp(w.amountIdr)}</T>
                <T style={styles.small}>{w.bank} {maskAccount(w.accountLast4)} · diajukan {fmt(w.requestedAt)}</T>
              </View>
              <View style={[styles.status, { backgroundColor: st.bg }]}><T w="medium" style={{ fontSize: 11, color: st.color }}>{st.label}</T></View>
            </View>
            {w.status === 'processing' ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <Press testID={`withdraw-succeed-${w.id}`} disabled={busy} onPress={() => void resolve(w.id, 'succeed')} style={[styles.chip, { borderColor: palette.success }]}>
                  <T style={{ fontSize: 12, color: palette.success }}>Simulasikan berhasil</T>
                </Press>
                <Press testID={`withdraw-fail-${w.id}`} disabled={busy} onPress={() => void resolve(w.id, 'fail')} style={[styles.chip, { borderColor: palette.danger }]}>
                  <T style={{ fontSize: 12, color: palette.danger }}>Simulasikan gagal</T>
                </Press>
              </View>
            ) : null}
          </View>
        );
      })}
      {isDemo ? <T style={[styles.small, { marginTop: 8 }]}>Riwayat contoh tersimpan di perangkat ini saja.</T> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  iconRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  iconBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: palette.white, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  iconText: { fontSize: 13, color: palette.blueDeep },
  simNote: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: palette.mist, borderRadius: 14, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: palette.mistBorder },
  center: { alignItems: 'center', gap: 10, padding: 20 },
  muted: { fontSize: 13, color: palette.gray },
  small: { fontSize: 11.5, color: palette.slate, marginTop: 2 },
  pill: { backgroundColor: palette.danger, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  summary: { backgroundColor: palette.mist, borderRadius: 18, padding: 16, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: palette.lineSoft },
  badge: { width: 34, height: 34, borderRadius: 17, backgroundColor: palette.mist, alignItems: 'center', justifyContent: 'center' },
  balanceRow: { flexDirection: 'row', gap: 8 },
  balance: { flex: 1, backgroundColor: palette.mist, borderRadius: 14, padding: 10 },
  emptyBox: { alignItems: 'center', gap: 8, padding: 18, marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: palette.line, borderStyle: 'dashed' },
  form: { marginTop: 8 },
  label: { fontSize: 12.5, color: palette.gray, marginTop: 12, marginBottom: 6 },
  input: { height: 46, borderRadius: 13, borderWidth: 1, borderColor: palette.mistBorder, backgroundColor: palette.white, paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 16, color: palette.navy },
  chip: { borderRadius: 16, borderWidth: 1, borderColor: palette.mistBorder, paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: palette.blue, borderColor: palette.blue },
  ack: { flexDirection: 'row', gap: 10, marginTop: 14, alignItems: 'flex-start' },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: palette.trackFill, alignItems: 'center', justifyContent: 'center' },
  wRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.lineSoft },
  status: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4 },
});
