import { useState, type FormEvent } from 'react';
import { NAME_MAX_LENGTH } from '../game/config';
import { validateName } from '../game/names';
import { PixelWizard } from '../pixel/characters';
import { PixelButton } from '../pixel/PixelUI';
import { Modal } from './ui';

/** First-launch pop-up: "You're a wizard, ___!" */
export function NamePrompt({ initial = '', onSubmit, onClose, title }: { initial?: string; onSubmit: (name: string) => void; onClose?: () => void; title?: string }) {
  const [name, setName] = useState(initial);
  const [touched, setTouched] = useState(false);
  const trimmed = name.trim();
  const check = validateName(name);
  // Don't scold an empty box; explain only once the player has typed something or tried to submit.
  const error = !check.ok && (touched || trimmed.length > 0) ? check.reason : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (check.ok) onSubmit(check.name);
  };

  return (
    <Modal onClose={onClose} className="name-prompt" labelledBy="name-title">
      <form onSubmit={submit}>
        <div className="name-prompt__hat" aria-hidden="true">
          <PixelWizard mode="cheer" scale={5} />
        </div>
        <h2 id="name-title" className="modal__title">
          {title ?? (
            <>
              You're a wizard,
              <br />
              <span className="name-prompt__name">{check.ok ? check.name : '...'}</span>!
            </>
          )}
        </h2>
        <label className="field">
          <span className="field__label">What should we call you?</span>
          <input
            className="input"
            value={name}
            maxLength={NAME_MAX_LENGTH}
            autoFocus
            autoComplete="nickname"
            placeholder="Enter your name"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'name-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {error && (
          <p id="name-error" className="field__error" role="alert">
            {error}
          </p>
        )}
        <div className="modal__actions">
          {onClose && (
            <PixelButton variant="parchment" onClick={onClose}>
              Cancel
            </PixelButton>
          )}
          <PixelButton type="submit" variant="gold" icon={onClose ? 'check' : 'wand'} disabled={!check.ok}>
            {onClose ? 'Save' : 'Begin my journey'}
          </PixelButton>
        </div>
      </form>
    </Modal>
  );
}
