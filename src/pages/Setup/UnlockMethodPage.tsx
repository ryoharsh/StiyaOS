import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import lockArtwork from '../../assets/stiya/cat_pin.png';
import Loader from '../../components/Loader';
import { LockInput } from '../../components/LockInput';
import SetupButton from '../../components/SetupButton';
import { useSetupStore } from '../../store/useSetupStore';
import { createVerifier, type LockMethod } from '../../utils/lockSecret';
import SetupLayoutPage from './SetupLayout';

const methods = [
    { id: 'pin', label: 'PIN', description: 'Use four digits to unlock your desktop.' },
    { id: 'pattern', label: 'Pattern', description: 'Draw or tap at least four different dots.' },
    { id: 'password', label: 'Password', description: 'Use a password with at least eight characters.' },
] as const;

export default function UnlockMethodPage() {
    const navigate = useNavigate();
    const [selected, setSelected] = useState<(typeof methods)[number]['id']>('pin');
    const [method, setMethod] = useState<LockMethod | null>(null);
    const [value, setValue] = useState('');
    const [first, setFirst] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const option = methods.find(item => item.id === (method ?? selected))!;

    function back() {
        if (busy) return;
        if (!method) {
            navigate(-1);
            return;
        }
        if (first !== null) setFirst(null);
        else setMethod(null);
        setValue('');
        setError('');
    }

    async function continueSetup(input = value) {
        if (busy) return;
        if (!method) {
            if (selected === 'pin') navigate('/createPin');
            else setMethod(selected);
            return;
        }

        if (first === null) {
            if (input.length < (method === 'password' ? 8 : 4)) {
                setError(option.description);
                return;
            }
            setFirst(input);
            setValue('');
            setError('');
            return;
        }

        if (first !== input) {
            setError('The entries do not match. Try again.');
            setValue('');
            return;
        }

        setBusy(true);
        setError('');
        try {
            const verifier = await createVerifier(input);
            useSetupStore.getState().setWizardData({ pin: null, lockMethods: { [method]: verifier } });
            navigate('/intro');
        } catch {
            setError('Could not save your unlock method. Try again.');
            setBusy(false);
        }
    }

    const title = method
        ? first === null ? 'Create a ' + method : 'Confirm your ' + method
        : 'Choose how to unlock StiyaOS';

    return (
        <SetupLayoutPage stepIndex={4} hideIndicator={busy} onBack={back}>
            <AnimatePresence mode="wait">
                {busy ? <Loader key="loader" /> : (
                    <motion.div key="content" initial={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex w-full h-full">
                        <div className="flex-2/5 flex items-center justify-center ps-20">
                            <img src={lockArtwork} alt="" className="rounded-2xl w-sm" />
                        </div>
                        <div className="flex-3/5 px-25 py-15 items-center justify-center flex flex-col">
                            <AnimatePresence mode="wait">
                                <motion.form
                                    key={title}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    transition={{ duration: 0.3 }}
                                    className="flex w-full flex-col items-center"
                                    onSubmit={event => { event.preventDefault(); void continueSetup(); }}
                                >
                                    <h1 className="text-3xl font-semibold text-gray-950 text-center">{title}</h1>
                                    <p className="text-md text-center mt-3 text-gray-600 max-w-md">
                                        {first === null ? option.description : 'Enter the same ' + method + ' again.'}
                                    </p>
                                    {method ? (
                                        <div className="mt-6 w-full max-w-md text-sm text-center">
                                            <LockInput setup method={method} value={value} setValue={setValue} label={title}
                                                onDraw={pattern => void continueSetup(pattern)} />
                                        </div>
                                    ) : (
                                        <div role="group" aria-label="Unlock method" className="flex gap-2 mt-7 bg-gray-100 rounded-xl p-1">
                                            {methods.map(item => (
                                                <button key={item.id} type="button" aria-pressed={selected === item.id}
                                                    onClick={() => setSelected(item.id)}
                                                    className={'px-5 py-2 rounded-lg text-sm font-medium transition cursor-pointer ' +
                                                        (selected === item.id ? 'bg-white shadow text-gray-900' : 'text-gray-500')}>
                                                    {item.label}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    {error && <p role="alert" className="mt-4 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-500">{error}</p>}
                                    <SetupButton disabled={!!method && !value} />
                                </motion.form>
                            </AnimatePresence>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </SetupLayoutPage>
    );
}
