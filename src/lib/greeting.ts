import { openPrompt } from '../components/Sheets';
import { useUser } from './store';

/** "Buenos días", "Buenas tardes" o "Buenas noches" según la hora. */
export function greetingFor(d = new Date()): string {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'Buenos días';
  if (h >= 12 && h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Pregunta el nombre para el saludo de la intro. Vacío = sin saludo. */
export function askName(first = false) {
  const { settings, setSettings } = useUser.getState();
  if (first) setSettings({ askedName: true });
  openPrompt({
    title: first ? '¿Cómo te llamas? 👋' : 'Tu nombre',
    hint: first
      ? 'Así te saludo cada vez que abras Ritmiax. Es opcional y se queda solo en tu celular.'
      : 'Se muestra en la intro al abrir la app. Déjalo vacío para quitar el saludo.',
    placeholder: 'Tu nombre',
    initial: settings.userName,
    confirm: 'Guardar',
    cancel: first ? 'Ahora no' : 'Cancelar',
    allowEmpty: true,
    onSubmit: (v) => setSettings({ userName: v.slice(0, 30) }),
  });
}
