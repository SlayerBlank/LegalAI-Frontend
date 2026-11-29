import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { finalize, of } from 'rxjs';
import { DraftResponse } from '../../models/response/draft-response';
import { BorradorService } from '../../services/borrador-service';
import { CaseOption, LegalRecordSourceService } from '../../services/legal-record-source.service';
import { DeleteRecordDialog } from '../../shared/legal-records/delete-record-dialog';
import { RecordFilter, RecordFilterValue } from '../../shared/legal-records/record-filter';
import { nonBlank, recordDateMatches, recordError } from '../../shared/legal-records/record-form';
import { RecordWorkspace } from '../../shared/legal-records/record-workspace';
import { I18N_PIPES } from '../../shared/i18n/i18n.pipes';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-borrador',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatProgressBarModule,
    RecordFilter,
    ...I18N_PIPES,
  ],
  templateUrl: './borrador-component.html',
  styleUrls: ['../../shared/legal-records/legal-records.css', './borrador-component.css'],
})
export class BorradorComponent {
  private readonly api = inject(BorradorService);
  private readonly source = inject(LegalRecordSourceService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly i18n = inject(I18nService);

  protected readonly workspace = new RecordWorkspace<DraftResponse>((draft) => draft.draftId);
  protected readonly cases = signal<CaseOption[]>([]);
  protected readonly caseError = signal('');
  protected readonly selected = signal<DraftResponse | null>(null);
  protected readonly editing = signal(false);
  protected readonly generating = signal(false);
  protected readonly generationValidation = signal(false);
  protected readonly search = signal('');
  protected readonly statuses = computed(() => [
    ...new Set([
      'Borrador',
      'En revisión',
      'Revisado',
      ...this.workspace.allRecords().map(({ status }) => status),
    ]),
  ]);

  protected readonly form = this.fb.group({
    caseId: this.fb.control<number | null>(null, Validators.required),
    title: this.fb.control('', [nonBlank, Validators.maxLength(255)]),
    status: this.fb.control('Borrador', [nonBlank, Validators.maxLength(50)]),
    prompt: this.fb.control('', Validators.maxLength(4000)),
    draftType: this.fb.control('', Validators.maxLength(100)),
    content: this.fb.control('', nonBlank),
  });

  protected readonly visible = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.workspace
      .records()
      .filter((draft) =>
        `${draft.title} ${this.caseTitle(draft.caseId)} ${draft.caseId}`
          .toLocaleLowerCase()
          .includes(query),
      );
  });

  constructor() {
    this.workspace.load(this.api.list());
    this.loadCases();
  }

  protected loadCases() {
    this.caseError.set('');
    this.source
      .cases()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cases) => this.cases.set(cases),
        error: (error: unknown) =>
          this.caseError.set(recordError(error, this.i18n.t('records.errCases'))),
      });
  }

  protected hasCase(id: number) {
    return this.cases().some((item) => item.caseId === id);
  }

  protected caseTitle(id: number) {
    return (
      this.cases().find((item) => item.caseId === id)?.title ??
      this.i18n.t('records.caseFallback', { id })
    );
  }

  protected open(id: number) {
    if (!this.canLeave()) return;
    this.workspace.run(
      this.api.get(id),
      (draft) => this.show(draft),
      this.i18n.t('drafts.errOpen'),
    );
  }

  protected create() {
    if (this.canLeave()) this.show(null);
  }

  protected save(reviewed = false, generate = false) {
    if (this.workspace.busy()) return;
    this.form.markAllAsTouched();
    this.generationValidation.set(generate);
    const { caseId, title, content, prompt, status, draftType } = this.form.getRawValue();
    const fields = this.form.controls;
    if (
      caseId === null ||
      (generate
        ? this.selected() !== null ||
          fields.title.invalid ||
          fields.status.invalid ||
          fields.prompt.invalid ||
          fields.draftType.invalid ||
          !draftType.trim() ||
          !prompt.trim()
        : this.form.invalid)
    )
      return;

    const input = {
      caseId,
      title: title.trim(),
      prompt: prompt.trim() || null,
      status: reviewed ? 'Revisado' : status.trim(),
    };
    const id = this.selected()?.draftId;
    const request = { ...input, content: content.trim() };
    this.generating.set(generate);
    this.workspace.run(
      (generate
        ? this.api.create({ ...input, draftType: draftType.trim() })
        : id === undefined
          ? this.api.create(request)
          : this.api.update(id, request)
      ).pipe(finalize(() => this.generating.set(false))),
      (draft) => {
        this.show(draft);
        this.workspace.saved(
          draft,
          this.i18n.t(
            reviewed
              ? 'drafts.reviewedNotice'
              : generate
                ? 'drafts.generatedNotice'
                : 'drafts.savedNotice',
          ),
        );
      },
      this.i18n.t('drafts.errSave'),
    );
  }

  protected remove(draft: DraftResponse) {
    this.dialog
      .open(DeleteRecordDialog, { data: draft.title })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.workspace.run(
          this.api.remove(draft.draftId),
          () => {
            this.close();
            this.workspace.removed(draft.draftId, this.i18n.t('drafts.deletedNotice'));
          },
          this.i18n.t('drafts.errDelete'),
        );
      });
  }

  protected filter({ caseId, value, from, to }: RecordFilterValue) {
    if (caseId !== null && value && from && to) {
      this.workspace.filter(() => this.api.filter(caseId, value, from, to));
      return;
    }
    this.workspace.filter(() => {
      const status = value.toLocaleLowerCase();
      const matches = this.workspace
        .allRecords()
        .filter(
          (draft) =>
            (caseId === null || draft.caseId === caseId) &&
            (!status || draft.status.toLocaleLowerCase() === status) &&
            recordDateMatches(draft.updatedAt, from, to),
        );
      return of(new Set(matches.map(({ draftId }) => draftId)));
    });
  }

  protected reload() {
    if (this.caseError()) this.loadCases();
    this.workspace.load(this.api.list());
  }

  protected cancel() {
    if (this.canLeave()) this.close();
  }

  private close() {
    this.generationValidation.set(false);
    this.selected.set(null);
    this.editing.set(false);
    this.form.reset();
  }

  private show(draft: DraftResponse | null) {
    this.generationValidation.set(false);
    this.workspace.feedback.set('');
    this.workspace.error.set('');
    this.selected.set(draft);
    this.form.reset(draft ? { ...draft, prompt: draft.prompt ?? '' } : undefined);
    this.editing.set(true);
  }

  private canLeave() {
    return !this.form.dirty || window.confirm(this.i18n.t('records.discard'));
  }
}
