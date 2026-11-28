import { useRef, useState } from 'react';
import { LockInput } from '../../components/LockInput';
import { useSetupStore } from '../../store/useSetupStore';
import type { WizardData } from '../../types';
import { createVerifier, matchesVerifier, type LockMethod } from '../../utils/lockSecret';

export function LockMethods() {
  const profile = useSetupStore(s => s.wizardData);
  const [verifiedProfile, setVerifiedProfile] = useState<WizardData | null>(null);
  const [method, select] = useState<LockMethod>('password');
  const [credential, setCredential] = useState('');
  const [first, setFirst] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const attempt = useRef(0);
  const configured = Boolean(profile.lockMethods?.[method]);
  const verified = verifiedProfile === profile;
  const currentMethod = profile.lockMethods?.password ? 'password' : profile.pin ? 'pin' : 'pattern';
  const enabled = [profile.pin && 'PIN', profile.lockMethods?.password && 'Password', profile.lockMethods?.pattern && 'Pattern'].filter(Boolean);

  function reset() {
    attempt.current++;
    setVerifiedProfile(null);
    setCredential('');
    setFirst('');
    setConfirm('');
    setMessage('');
    setBusy(false);
  }

  async function verify() {
    if (busy || !credential) return;
    const request = ++attempt.current;
    setBusy(true);
    setMessage('');
    try {
      const verifier = currentMethod !== 'pin' && profile.lockMethods?.[currentMethod];
      const valid = currentMethod === 'pin' ? credential === profile.pin : verifier && await matchesVerifier(credential, verifier);
      if (request !== attempt.current || useSetupStore.getState().wizardData !== profile) return;
      setCredential('');
      if (valid) setVerifiedProfile(profile);
      else setMessage('Incorrect current ' + currentMethod + '.');
    } catch {
      if (request === attempt.current) setMessage('Could not verify your credential. Try again.');
    } finally {
      if (request === attempt.current) setBusy(false);
    }
  }

  async function save(remove: boolean) {
    if (busy || !verified || useSetupStore.getState().wizardData !== verifiedProfile) return;
    if (!remove && (first.length < (method === 'password' ? 8 : 4) || first !== confirm)) {
      setMessage(first !== confirm ? 'The entries do not match.' : method === 'password' ? 'Use at least 8 characters.' : 'Use at least 4 different dots.');
      return;
    }
    if (remove && !profile.pin && Object.keys(profile.lockMethods ?? {}).length <= 1) {
      setMessage('Add another unlock method first.');
      return;
    }
    const request = ++attempt.current;
    setBusy(true);
    setMessage('');
    try {
      const record = remove ? null : await createVerifier(first);
      const current = useSetupStore.getState();
      if (request !== attempt.current || current.wizardData !== verifiedProfile) return;
      const methods = { ...current.wizardData.lockMethods };
      if (record) methods[method] = record;
      else delete methods[method];
      current.setWizardData({ lockMethods: methods });
      reset();
      setMessage(remove ? 'Unlock method removed.' : 'Unlock method saved.');
    } catch {
      if (request === attempt.current) setMessage('Could not save this unlock method.');
    } finally {
      if (request === attempt.current) setBusy(false);
    }
  }

  return <details className="stiya-settings__lock-methods" onToggle={event => {
    if (!event.currentTarget.open) reset();
  }}>
    <summary><span><strong>Manage unlock methods</strong><small>{enabled.length ? 'Enabled: ' + enabled.join(', ') : 'No unlock method configured'}</small></span></summary>
    <form onSubmit={event => {
      event.preventDefault();
      if (verified) void save(false);
      else void verify();
    }}>
      <fieldset disabled={busy || !enabled.length} className="stiya-settings__lock-form">
        {!verified ? <>
          <div className="stiya-settings__lock-card">
            <h4>Verify your identity</h4>
            {currentMethod === 'pin' ? <label className="grid gap-1">Current PIN
              <input type="password" inputMode="numeric" maxLength={4} className="stiya-media__field" value={credential} onChange={e => setCredential(e.target.value)} />
            </label> : <LockInput settings method={currentMethod} value={credential} setValue={setCredential} label={'Current ' + currentMethod} />}
          </div>
          <div><button type="submit" className="stiya-media__button" disabled={!credential}>{busy ? 'Verifying…' : 'Verify and continue'}</button></div>
        </> : <>
          <label className="grid gap-1">Method to manage
            <select className="stiya-media__field" value={method} onChange={event => {
              select(event.target.value as LockMethod);
              setFirst('');
              setConfirm('');
              setMessage('');
            }}>
              <option value="password">Password</option><option value="pattern">Pattern</option>
            </select>
          </label>
          <div className="stiya-settings__lock-card">
            <h4>{configured ? 'Change ' : 'Add '}{method}</h4>
            <LockInput settings method={method} label={method === 'password' ? 'New lock password (8+ characters)' : 'New pattern (4+ dots)'} value={first} setValue={setFirst} />
            <LockInput settings method={method} label={'Confirm ' + method} value={confirm} setValue={setConfirm} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="stiya-media__button" disabled={!first || !confirm}>{busy ? 'Saving…' : 'Save ' + method}</button>
            {configured && <button type="button" className="stiya-media__button" onClick={() => void save(true)}>Remove {method}</button>}
            <button type="button" className="stiya-media__button" onClick={reset}>Cancel</button>
          </div>
        </>}
        {message && <p role="status">{message}</p>}
      </fieldset>
    </form>
  </details>;
}
