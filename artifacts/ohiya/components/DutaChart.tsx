import React, { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { fonts, palette } from '@/constants/colors';
import { T } from '@/components/ui';

export type DutaChartPoint = { month: string; recruits: number; network: number };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export function monthLabel(ym: string, long = false) {
  const [y, m] = ym.split('-').map(Number);
  const name = MONTHS[(m || 1) - 1] ?? ym;
  return long ? `${name} ${y}` : `${name} '${String(y).slice(2)}`;
}

const H = 190;
const PAD = { l: 28, r: 6, t: 14, b: 34 };

export function DutaChart({ data }: { data: DutaChartPoint[] }) {
  const [w, setW] = useState(0);
  const max = Math.max(0, ...data.map((d) => Math.max(d.recruits, d.network)));
  const top = Math.max(4, Math.ceil(max / 4) * 4);
  const ticks = [0, top / 4, top / 2, (top * 3) / 4, top];
  const plotW = Math.max(0, w - PAD.l - PAD.r);
  const plotH = H - PAD.t - PAD.b;
  const slot = data.length ? plotW / data.length : 0;
  const bw = Math.max(3, Math.min(14, slot * 0.3));
  const y = (v: number) => PAD.t + plotH - (v / top) * plotH;
  const dense = data.length > 6;
  const allZero = max === 0;

  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel={
      `Grafik bulanan: ${data.map((d) => `${monthLabel(d.month, true)} rekrutan ${d.recruits}, jaringan ${d.network}`).join('; ')}`
    }>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 8 }}>
        <Legend color={palette.blue} label="Rekrutan langsung" />
        <Legend color={palette.cyan} label="Jaringan level 2" />
      </View>
      {w > 0 ? (
        <Svg width={w} height={H}>
          {ticks.map((t) => (
            <React.Fragment key={t}>
              <Line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke={palette.lineSoft} strokeWidth={1} />
              <SvgText x={PAD.l - 6} y={y(t) + 3.5} fontSize={10} fill={palette.chartLabel} textAnchor="end" fontFamily={fonts.regular}>
                {Number.isInteger(t) ? t : ''}
              </SvgText>
            </React.Fragment>
          ))}
          {data.map((d, i) => {
            const cx = PAD.l + slot * i + slot / 2;
            const hr = Math.max(d.recruits > 0 ? 2 : 0, (d.recruits / top) * plotH);
            const hn = Math.max(d.network > 0 ? 2 : 0, (d.network / top) * plotH);
            const [, m] = d.month.split('-');
            const showYear = !dense || i === 0 || m === '01';
            return (
              <React.Fragment key={d.month}>
                <Rect x={cx - bw - 1} y={PAD.t + plotH - hr} width={bw} height={hr} rx={Math.min(4, bw / 2)} fill={palette.blue} />
                <Rect x={cx + 1} y={PAD.t + plotH - hn} width={bw} height={hn} rx={Math.min(4, bw / 2)} fill={palette.cyan} />
                {d.recruits === 0 ? <Rect x={cx - bw - 1} y={PAD.t + plotH - 1} width={bw} height={1.5} fill={palette.trackFill} /> : null}
                {d.network === 0 ? <Rect x={cx + 1} y={PAD.t + plotH - 1} width={bw} height={1.5} fill={palette.trackFill} /> : null}
                <SvgText x={cx} y={H - PAD.b + 15} fontSize={dense ? 9 : 10.5} fill={palette.chartLabel} textAnchor="middle" fontFamily={fonts.regular}>
                  {MONTHS[Number(m) - 1]}
                </SvgText>
                {showYear ? (
                  <SvgText x={cx} y={H - PAD.b + 28} fontSize={9} fill={palette.slate} textAnchor="middle" fontFamily={fonts.light}>
                    {d.month.slice(0, 4)}
                  </SvgText>
                ) : null}
              </React.Fragment>
            );
          })}
        </Svg>
      ) : <View style={{ height: H }} />}
      {allZero ? (
        <T w="light" style={{ fontSize: 12, color: palette.slate, textAlign: 'center', marginTop: 2 }}>
          Belum ada rekrutan atau jaringan baru di rentang ini. Semua bulan bernilai 0.
        </T>
      ) : null}
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <T w="light" style={{ fontSize: 12, color: palette.gray }}>{label}</T>
    </View>
  );
}
