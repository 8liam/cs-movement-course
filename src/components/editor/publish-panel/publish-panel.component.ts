import type { BoardMap } from '../../../board/board-map';
import { writeMap } from '../../../lib/map-file/write-map';
import { MAP_EXTENSION } from '../../../lib/map-folder/map-folder.config';
import { isOnSite, mapAddress, publishPage, pullsAddress } from '../../../lib/publish/publish-address';
import type { PublishWay } from '../../../lib/publish/publish-address';
import { cleanLogin, cleanName, loginProblem, nameProblem } from '../../../lib/publish/publish-names';
import type { Standing } from '../../../lib/publish/publish-source';
import { button, el } from '../../../utils/dom';
import { closeBeside } from '../dialog/dialog.component';
import { canSend, isUpdate, noteOnRuns, notesOnMap, standingText, stepsFor } from './publish-card';
import { PUBLISH_TEXT, TYPING_PAUSE } from './publish-panel.config';
import type { PublishNote, PublishPanelOptions, SentMap } from './publish-panel.types';

function linkTo(className: string, text: string, address: string): HTMLAnchorElement {
  const link = el('a', className, text);
  link.href = address;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

/** A field with its name above it and room for what is wrong with it. */
class NameField {
  readonly input = el('input', 'ed-input');
  readonly root: HTMLElement;
  private readonly problem = el('small', 'ed-problem');

  constructor(id: string, label: string, onInput: () => void, ...behind: readonly HTMLElement[]) {
    this.input.id = `editor-publish-${id}`;
    this.input.spellcheck = false;
    this.input.autocapitalize = 'off';
    this.input.autocomplete = 'off';
    this.problem.id = `${this.input.id}-problem`;
    this.input.setAttribute('aria-describedby', this.problem.id);
    this.input.addEventListener('input', onInput);
    const name = el('label', '', label);
    name.htmlFor = this.input.id;
    this.root = el('div', 'ed-publish-field', name, el('div', 'ed-controls', this.input, ...behind), this.problem);
  }

  tell(problem: string | null): void {
    this.problem.textContent = problem ?? '';
    if (problem === null) this.input.removeAttribute('aria-invalid');
    else this.input.setAttribute('aria-invalid', 'true');
  }
}

/** Takes a finished map to a pull request. It opens pages of GitHub and never signs in or sends anything itself. */
export class PublishPanel {
  readonly root = el('dialog', 'ed-dialog ed-publish');
  private readonly options: PublishPanelOptions;
  private readonly title = el('h2', '', PUBLISH_TEXT.title);
  private readonly notes = el('ul', 'ed-publish-notes');
  private readonly login: NameField;
  private readonly name: NameField;
  private readonly address = el('p', 'ed-publish-address');
  private readonly standingBox = el('div', 'ed-publish-standing');
  private readonly said = el('p', 'ed-note');
  private readonly send: HTMLButtonElement;
  private readonly form: HTMLFormElement;
  private readonly steps = el('div');
  /** Null while GitHub is asked, and while there is nothing to ask about. */
  private standing: Standing | null = null;
  private mapNotes: readonly PublishNote[] = [];
  private runNote: PublishNote = noteOnRuns(null);
  private sent: SentMap | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Goes up with each question, so that an old answer is known as one. */
  private asked = 0;

  constructor(options: PublishPanelOptions) {
    this.options = options;
    this.login = new NameField('login', PUBLISH_TEXT.login, () => this.onNames());
    this.name = new NameField('name', PUBLISH_TEXT.name, () => this.onNames(), el('span', 'ed-unit', MAP_EXTENSION));
    this.send = button('ed-button ed-play', PUBLISH_TEXT.publish, () => undefined);
    this.send.type = 'submit';
    this.standingBox.role = 'status';
    this.said.role = 'status';
    this.title.id = 'editor-publish-title';
    this.title.tabIndex = -1;
    this.root.setAttribute('aria-labelledby', this.title.id);
    this.form = el(
      'form', '',
      el('p', '', PUBLISH_TEXT.about),
      el('h3', '', PUBLISH_TEXT.before),
      this.notes,
      el('div', 'ed-publish-names', this.login.root, this.name.root),
      this.address,
      this.standingBox,
      ...(isOnSite(options.repository) ? [el('p', 'ed-note', PUBLISH_TEXT.licence)] : []),
      this.said,
      el('div', 'ed-actions ed-foot', this.send, button('ed-button', PUBLISH_TEXT.copy, () => void this.copyOnly()), button('ed-button', PUBLISH_TEXT.close, () => this.root.close())),
    );
    this.form.noValidate = true;
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.publish(isUpdate(this.standing) ? 'update' : 'new');
    });
    closeBeside(this.root);
    this.root.append(this.title, this.form, this.steps);
    this.root.addEventListener('close', () => {
      // It comes a moment later, and the dialog may be open again by then.
      if (!this.root.open) this.forgetQuestion();
    });
  }

  dispose(): void {
    this.forgetQuestion();
    this.root.close();
  }

  open(): void {
    if (this.root.open) return;
    const { options, login, name } = this;
    if (login.input.value === '') login.input.value = options.login() ?? '';
    if (name.input.value === '') name.input.value = options.id;
    this.mapNotes = notesOnMap(options.mapOf());
    this.runNote = noteOnRuns(null);
    this.root.showModal();
    this.showForm();
    void this.lookAtRuns();
  }

  // -- Before -----------------------------------------------------------------

  private showForm(): void {
    this.title.textContent = PUBLISH_TEXT.title;
    this.form.hidden = false;
    this.steps.hidden = true;
    this.say('', this.form);
    this.drawNotes();
    this.lookUp();
    (this.map === null ? this.login.input : this.title).focus();
  }

  private async lookAtRuns(): Promise<void> {
    const { check } = this.options;
    await check.refresh().catch(() => undefined);
    this.runNote = noteOnRuns(check.view);
    this.drawNotes();
  }

  private drawNotes(): void {
    this.notes.replaceChildren(...[...this.mapNotes, this.runNote].map(({ tone, text, actions }) => {
      const buttons = actions.map(({ action, name }) => button('ed-button', name, () => {
        this.root.close();
        this.options.onAction(action);
      }));
      const row = el('li', '', el('span', '', text), ...(buttons.length === 0 ? [] : [el('div', 'ed-actions', ...buttons)]));
      row.dataset['tone'] = tone;
      return row;
    }));
  }

  /** What is typed, when both names are good. */
  private get map(): BoardMap | null {
    const [owner, id] = [cleanLogin(this.login.input.value), cleanName(this.name.input.value)];
    return loginProblem(owner) === null && nameProblem(id) === null ? { owner, id } : null;
  }

  private onNames(): void {
    // An empty field is not wrong before the button is pressed.
    const [login, name] = [cleanLogin(this.login.input.value), cleanName(this.name.input.value)];
    this.login.tell(login === '' ? null : loginProblem(login));
    this.name.tell(name === '' ? null : nameProblem(name));
    this.said.textContent = '';
    this.lookUp(TYPING_PAUSE);
  }

  private forgetQuestion(): void {
    this.asked++;
    clearTimeout(this.timer);
  }

  private lookUp(pause = 0): void {
    this.forgetQuestion();
    this.standing = null;
    this.drawStanding();
    const { map, asked } = this;
    if (map === null) return;
    this.timer = setTimeout(() => {
      void this.options.source.standing(map, this.options.mapOf()).catch((): Standing => ({ kind: 'offline' })).then((standing) => {
        if (asked !== this.asked) return;
        this.standing = standing;
        this.drawStanding();
      });
    }, pause);
  }

  private drawStanding(): void {
    const { map, standing, sent, options: { repository } } = this;
    this.send.disabled = !canSend(this.mapNotes, standing) || (map !== null && standing === null);
    this.send.textContent = isUpdate(standing) ? PUBLISH_TEXT.update : PUBLISH_TEXT.publish;
    if (map === null) {
      this.address.replaceChildren(PUBLISH_TEXT.incomplete);
      this.standingBox.replaceChildren();
      return;
    }
    const address = mapAddress(repository, map);
    const isThere = standing !== null && 'isListed' in standing;
    const [before, after] = isOnSite(repository) ? [PUBLISH_TEXT.goesTo, PUBLISH_TEXT.isAt] : [PUBLISH_TEXT.fileGoesTo, PUBLISH_TEXT.fileIsAt];
    this.address.replaceChildren(
      `${isThere ? after : before} `,
      isThere ? linkTo('', address, address) : el('b', '', address),
    );
    const others = standing?.kind === 'new' ? standing.others : [];
    const isSent = sent !== null && sent.map.owner === map.owner && sent.map.id === map.id && standing?.kind !== 'same';
    this.standingBox.replaceChildren(
      el('p', '', standing === null ? PUBLISH_TEXT.asking : standingText(standing)),
      ...(others.length === 0 ? [] : [el('p', '', PUBLISH_TEXT.others), el('div', 'ed-actions', ...others.map((id) => button('ed-button', id, () => this.take(id))))]),
      ...(isSent ? [el('p', '', PUBLISH_TEXT.sentBefore), el('div', 'ed-actions', button('ed-button', PUBLISH_TEXT.showSteps, () => this.showSteps(sent)), linkTo('ed-button', PUBLISH_TEXT.pulls, pullsAddress(repository, map.owner)))] : []),
    );
    this.standingBox.dataset['kind'] = standing?.kind ?? 'asking';
  }

  /** The person has a map there under another name. */
  private take(id: string): void {
    this.name.input.value = id;
    this.name.input.focus();
    this.onNames();
  }

  // -- Sending ----------------------------------------------------------------

  /** Right over the buttons, because they are what it is about. */
  private say(text: string, part: HTMLElement): void {
    this.said.textContent = text;
    part.querySelector('.ed-foot')?.before(this.said);
  }

  private async copy(text: string): Promise<boolean> {
    try {
      await this.options.copy(text);
      return true;
    } catch {
      return false;
    }
  }

  private async copyOnly(): Promise<void> {
    const text = writeMap(this.options.mapOf());
    if (await this.copy(text)) this.said.textContent = PUBLISH_TEXT.copied;
    else {
      this.said.textContent = PUBLISH_TEXT.copyFailed;
      if (this.root.querySelector('textarea') === null) this.said.after(this.textBox(text));
    }
  }

  private async publish(way: PublishWay): Promise<void> {
    const { map, options } = this;
    if (map === null) {
      const [login, name] = [loginProblem(cleanLogin(this.login.input.value)), nameProblem(cleanName(this.name.input.value))];
      this.login.tell(login);
      this.name.tell(name);
      (login === null ? this.name : this.login).input.focus();
      return;
    }
    this.login.input.value = map.owner;
    this.name.input.value = map.id;
    options.onLogin(map.owner);
    const text = writeMap(options.mapOf());
    const page = publishPage(options.repository, map, text, way);
    // Also when the address has the map: GitHub may lose it on the way through the sign-in or the fork.
    const wasCopied = await this.copy(text);
    if (!this.root.open) return;
    this.sent = { map, text, page, wasCopied };
    this.showSteps(this.sent);
    if (page.hasFile || wasCopied) window.open(page.address, '_blank', 'noopener,noreferrer');
  }

  // -- After ------------------------------------------------------------------

  private textBox(text: string): HTMLElement {
    const box = el('textarea', 'ed-input ed-publish-text');
    box.readOnly = true;
    box.value = text;
    box.ariaLabel = PUBLISH_TEXT.text;
    box.addEventListener('focus', () => box.select());
    return box;
  }

  private showSteps(sent: SentMap): void {
    const { repository, isMac } = this.options;
    const { map, text, page, wasCopied } = sent;
    const isByHand = !wasCopied && !page.hasFile;
    this.forgetQuestion();
    this.title.textContent = PUBLISH_TEXT.stepsTitle;
    this.form.hidden = true;
    this.steps.hidden = false;
    this.steps.replaceChildren(
      el('p', '', isByHand ? PUBLISH_TEXT.stepsManual : PUBLISH_TEXT.stepsAbout),
      ...(isByHand ? [this.textBox(text)] : []),
      el('ol', 'ed-publish-steps', ...stepsFor(page, wasCopied, isMac).map((step) => el('li', '', step))),
      el('p', '', PUBLISH_TEXT.after),
      el('p', 'ed-publish-address', el('b', '', mapAddress(repository, map))),
      ...(page.way === 'new' ? [el('div', 'ed-publish-instead', PUBLISH_TEXT.isThere, button('ed-button', PUBLISH_TEXT.updateInstead, () => void this.publish('update')))] : []),
      el(
        'div', 'ed-actions ed-foot',
        linkTo('ed-button ed-play', isByHand ? PUBLISH_TEXT.open : PUBLISH_TEXT.again, page.address),
        button('ed-button', PUBLISH_TEXT.copy, () => void this.copyOnly()),
        linkTo('ed-button', PUBLISH_TEXT.pulls, pullsAddress(repository, map.owner)),
        button('ed-button', PUBLISH_TEXT.back, () => this.showForm()),
        button('ed-button', PUBLISH_TEXT.close, () => this.root.close()),
      ),
    );
    this.say('', this.steps);
    this.title.focus();
  }
}
