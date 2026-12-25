import { useState } from 'react';
import { CheckCircle2, RotateCcw, Save, ShieldAlert } from 'lucide-react';
import { verifyCheckpointIntegrity, type SaveCheckpoint } from '../../core/autosaveEngine';
import type { PlatformSettings } from '../../core/types';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

export function AutosaveView({
  checkpoints,
  settings,
  onCreateCheckpoint,
  onRestoreCheckpoint,
  onSimulateCorruption,
  onUpdateSettings,
}: {
  checkpoints: SaveCheckpoint[];
  settings: PlatformSettings;
  onCreateCheckpoint: (label: string) => void;
  onRestoreCheckpoint: (chk: SaveCheckpoint) => void;
  onSimulateCorruption: () => string;
  onUpdateSettings: (patch: Partial<PlatformSettings>) => void;
}) {
  const [label, setLabel] = useState('Manual Checkpoint');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleCreate = () => {
    const clean = label.trim() || 'Manual Checkpoint';
    onCreateCheckpoint(clean);
    setStatusMsg(`Atomic checkpoint "${clean}" verified and saved.`);
  };

  const handleCorruptionTest = () => {
    const msg = onSimulateCorruption();
    setStatusMsg(msg);
  };

  return (
    <div>
      <SectionHeader
        title="Autosave Manager"
        subtitle="Atomic checkpointing with deterministic integrity checksums, corruption rejection, and multi-generation backup retention. Never overwrites the last known-good backup with an invalid save."
        action={
          <SecondaryButton onClick={handleCorruptionTest}>
            <ShieldAlert className="w-4 h-4" />
            Test Corruption Guard
          </SecondaryButton>
        }
      />

      <Panel className="mb-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <label htmlFor="chk-label" className="block text-xs text-[#989fb3] mb-1.5">Checkpoint Label</label>
            <input
              id="chk-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="autosave-interval" className="block text-xs text-[#989fb3] mb-1.5">Autosave Interval (sec)</label>
            <input
              id="autosave-interval"
              type="number"
              min={30}
              max={3600}
              value={settings.autosaveIntervalSeconds}
              onChange={(e) => onUpdateSettings({ autosaveIntervalSeconds: Math.max(30, Number(e.target.value) || 180) })}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="backup-gen" className="block text-xs text-[#989fb3] mb-1.5">Max Generations</label>
            <input
              id="backup-gen"
              type="number"
              min={2}
              max={20}
              value={settings.maxBackupGenerations}
              onChange={(e) => onUpdateSettings({ maxBackupGenerations: Math.max(2, Math.min(20, Number(e.target.value) || 6)) })}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#22d3ee]"
            />
          </div>
          <div className="md:col-span-2">
            <PrimaryButton onClick={handleCreate} className="w-full">
              <Save className="w-4 h-4" />
              Save Now
            </PrimaryButton>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#1d202d] flex flex-wrap items-center justify-between gap-3 text-xs text-[#989fb3]">
          <span className="font-mono">Directory: {settings.saveDirectory}</span>
          <label className="inline-flex items-center gap-2 cursor-pointer text-[#c2c7d6]">
            <input
              type="checkbox"
              checked={settings.saveOnExit}
              onChange={(e) => onUpdateSettings({ saveOnExit: e.target.checked })}
              className="accent-[#ff3e8a]"
            />
            Save checkpoint on exit
          </label>
        </div>

        {statusMsg ? (
          <div className="mt-3 rounded-lg bg-[#0b0c12] border border-[#22d3ee]/40 px-3.5 py-2 text-xs text-[#67e8f9] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        ) : null}
      </Panel>

      <Panel>
        <h2 className="text-base font-semibold text-white mb-3">Verified Backup History ({checkpoints.length})</h2>
        {checkpoints.length === 0 ? (
          <p className="text-sm text-[#8b92a8] py-4">No checkpoints recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#232634] text-xs text-[#989fb3]">
                  <th className="py-2 pr-4 font-medium">Label</th>
                  <th className="py-2 pr-4 font-medium">Reason</th>
                  <th className="py-2 pr-4 font-medium">Checksum</th>
                  <th className="py-2 pr-4 text-right font-medium">Size</th>
                  <th className="py-2 pr-4 font-medium">Integrity</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b1e29]">
                {checkpoints.map((chk) => {
                  const check = verifyCheckpointIntegrity(chk);
                  return (
                    <tr key={chk.id}>
                      <td className="py-2.5 pr-4">
                        <div className="text-white font-medium">{chk.label}</div>
                        <div className="text-xs text-[#8b92a8]">{new Date(chk.createdAt).toLocaleString()}</div>
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-[#c2c7d6]">{chk.reason}</td>
                      <td className="py-2.5 pr-4 text-xs font-mono text-[#67e8f9]">{chk.checksum}</td>
                      <td className="py-2.5 pr-4 text-xs font-mono tabular-nums text-right text-white">{chk.byteSize} B</td>
                      <td className={`py-2.5 pr-4 text-xs font-medium ${check.valid ? 'text-[#34d399]' : 'text-[#fb7185]'}`}>
                        {check.valid ? 'Valid' : 'Corrupted'}
                      </td>
                      <td className="py-2.5 text-right">
                        <SecondaryButton
                          disabled={!check.valid}
                          onClick={() => {
                            onRestoreCheckpoint(chk);
                            setStatusMsg(`Restored configuration from "${chk.label}".`);
                          }}
                          className="text-xs py-1 px-2.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore
                        </SecondaryButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
