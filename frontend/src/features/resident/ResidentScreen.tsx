import { useState } from 'react';
import { Panel, StatusBadge, primaryBtnStyle, secondaryBtnStyle } from '../../design/Primitives';
import type { OverviewZone, PlanResponse } from '../../lib/types';

type Lang = 'en' | 'hi';

const ZONE_NAMES_HI: Record<string, string> = {
  Z1: 'सिविल अस्पताल',
  Z2: 'ओल्ड मार्केट',
  Z3: 'रिवरसाइड कॉलोनी',
  Z4: 'हिल एक्सटेंशन',
  Z5: 'टेक पार्क',
  Z6: 'इंडस्ट्रियल एस्टेट',
};

const COPY = {
  en: {
    title: 'Today’s water supply',
    pickZone: 'Choose your area',
    morning: 'Morning',
    evening: 'Evening',
    noCut: 'Normal supply expected today.',
    cutNote: 'Supply is slightly reduced today to keep water available for everyone and the hospital.',
    tipsTitle: 'Three simple tips',
    tips: [
      'Fill clean covered vessels during morning supply.',
      'Close taps tightly while washing or brushing.',
      'Reuse vegetable-rinse water for plants or cleaning floors.',
    ],
    reportTitle: 'Report a leak',
    locationPlaceholder: 'Street or landmark near the leak',
    reportBtn: 'Send leak report',
    reported: 'Thank you. Your report is noted for the field team.',
  },
  hi: {
    title: 'आज की पानी की आपूर्ति',
    pickZone: 'अपना क्षेत्र चुनें',
    morning: 'सुबह',
    evening: 'शाम',
    noCut: 'आज सामान्य आपूर्ति की उम्मीद है।',
    cutNote: 'सभी घरों और अस्पताल के लिए पानी बचाने हेतु आज आपूर्ति थोड़ी कम है।',
    tipsTitle: 'तीन सरल सुझाव',
    tips: [
      'सुबह की आपूर्ति के समय साफ और ढके बर्तनों में पानी भर लें।',
      'धोने या ब्रश करते समय नल को अच्छी तरह बंद रखें।',
      'सब्जी धोने का पानी पौधों या फर्श सफाई में दोबारा उपयोग करें।',
    ],
    reportTitle: 'लीकेज की सूचना दें',
    locationPlaceholder: 'लीकेज के पास की गली या पहचान',
    reportBtn: 'सूचना भेजें',
    reported: 'धन्यवाद। आपकी सूचना फील्ड टीम के लिए दर्ज कर ली गई है।',
  },
};

export function ResidentScreen({
  zones,
  plan,
}: {
  zones: OverviewZone[];
  plan: PlanResponse | null;
}) {
  const [lang, setLang] = useState<Lang>('en');
  const [zoneId, setZoneId] = useState<string>('Z3');
  const [locationText, setLocationText] = useState('');
  const [reported, setReported] = useState(false);

  const t = COPY[lang];
  const alloc = plan?.allocations.find((a) => a.zone_id === zoneId);
  const windows = alloc?.windows ?? [
    { label: 'Morning', start_hour: '06:00', end_hour: '09:00', duration_hours: 3, volume_ml: 0 },
    { label: 'Evening', start_hour: '17:30', end_hour: '19:30', duration_hours: 2, volume_ml: 0 },
  ];
  const isCut = alloc ? alloc.pct_of_demand < 99 : false;

  return (
    <div
      style={{
        maxWidth: '480px',
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        fontFamily: lang === 'hi' ? 'var(--font-hi)' : 'var(--font-body)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <h2 style={{ fontSize: '22px', fontWeight: 700 }}>{t.title}</h2>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            onClick={() => setLang('en')}
            style={lang === 'en' ? primaryBtnStyle : secondaryBtnStyle}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLang('hi')}
            style={lang === 'hi' ? primaryBtnStyle : secondaryBtnStyle}
          >
            हिन्दी
          </button>
        </div>
      </div>

      <Panel>
        <label htmlFor="resident-zone" style={{ display: 'block', fontSize: '13px', color: 'var(--muted)', marginBottom: '6px' }}>
          {t.pickZone}
        </label>
        <select
          id="resident-zone"
          value={zoneId}
          onChange={(e) => setZoneId(e.target.value)}
          style={{
            width: '100%',
            padding: '10px',
            minHeight: '44px',
            fontSize: '15px',
            border: '1px solid var(--line)',
            borderRadius: '6px',
            background: 'var(--paper)',
            color: 'var(--ink)',
          }}
        >
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {lang === 'hi' ? (ZONE_NAMES_HI[z.id] ?? z.name) : z.name}
            </option>
          ))}
        </select>

        <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {windows.map((w) => (
            <div
              key={w.label}
              style={{
                padding: '14px',
                border: '1px solid var(--line)',
                background: 'var(--water-soft)',
                borderRadius: '2px',
              }}
            >
              <div style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: 600 }}>
                {w.label === 'Morning' ? t.morning : t.evening}
              </div>
              <div className="tabular-nums" style={{ fontSize: '28px', fontWeight: 700, color: 'var(--ink)' }}>
                {w.start_hour} – {w.end_hour}
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: '14px' }}>
          <StatusBadge severity={isCut ? 'watch' : 'normal'} label={isCut ? (lang === 'hi' ? 'आपूर्ति कम' : 'Reduced supply') : (lang === 'hi' ? 'सामान्य' : 'Normal')} />
          <p style={{ margin: '8px 0 0', fontSize: '15px' }}>{isCut ? t.cutNote : t.noCut}</p>
        </div>
      </Panel>

      <Panel title={t.tipsTitle}>
        <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '15px' }}>
          {t.tips.map((tip, idx) => (
            <li key={idx}>{tip}</li>
          ))}
        </ul>
      </Panel>

      <Panel title={t.reportTitle}>
        {reported ? (
          <p style={{ margin: 0, color: 'var(--ok)', fontWeight: 600 }}>{t.reported}</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input
              type="text"
              placeholder={t.locationPlaceholder}
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                minHeight: '44px',
                border: '1px solid var(--line)',
                borderRadius: '6px',
                background: 'var(--paper)',
                color: 'var(--ink)',
              }}
            />
            <button
              type="button"
              disabled={!locationText.trim()}
              onClick={() => {
                setReported(true);
                setLocationText('');
              }}
              style={primaryBtnStyle}
            >
              {t.reportBtn}
            </button>
          </div>
        )}
      </Panel>
    </div>
  );
}
