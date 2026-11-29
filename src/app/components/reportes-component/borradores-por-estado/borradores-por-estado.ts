import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CaseResponse } from '../../../models/expediente';
import { BorradorService } from '../../../services/borrador-service';
import { ExpedienteService } from '../../../services/expediente-service';
import { I18N_PIPES } from '../../../shared/i18n/i18n.pipes';
import { ReportChartComponent } from '../report-chart/report-chart';
import { ReportShellComponent } from '../report-shell/report-shell';
import { ReportQuery, ReportRow, countBy, invalidRange } from '../report-state';
import { ReportTableComponent } from '../report-table/report-table';

/** HU-137: borradores por estado, con filtro de expediente y fecha de modificación (HU-64). */
@Component({
  selector: 'app-reporte-borradores-por-estado',
  standalone: true,
  imports: [
    FormsModule,
    ReportShellComponent,
    ReportChartComponent,
    ReportTableComponent,
    ...I18N_PIPES,
  ],
  templateUrl: './borradores-por-estado.html',
  styleUrls: ['../report-common.css', './borradores-por-estado.css'],
})
export class BorradoresPorEstadoComponent {
  private readonly drafts = inject(BorradorService);
  private readonly casesApi = inject(ExpedienteService);
  private readonly destroyRef = inject(DestroyRef);

  readonly query = new ReportQuery<{ status: string }>(this.destroyRef);
  readonly cases = signal<CaseResponse[]>([]);
  readonly caseId = signal<number | null>(null);
  readonly from = signal('');
  readonly to = signal('');
  readonly filterError = signal('');
  readonly caseListError = signal(false);
  readonly rangeError = computed(() => invalidRange(this.from(), this.to()));

  readonly rows = computed<ReportRow[]>(() =>
    countBy(this.query.data(), (draft) => draft.status?.trim() || '—'),
  );

  constructor() {
    this.loadCases();
    this.apply();
  }

  loadCases(): void {
    this.caseListError.set(false);
    this.casesApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cases) => this.cases.set(cases),
        error: () => this.caseListError.set(true),
      });
  }

  apply(): void {
    this.filterError.set('');
    if (this.rangeError()) {
      this.filterError.set('reports.errRange');
      return;
    }
    const caseId = this.caseId();
    const from = this.from();
    const to = this.to();
    this.query.run(() => this.drafts.filterRecords(caseId, null, from, to));
  }

  clear(): void {
    this.caseId.set(null);
    this.from.set('');
    this.to.set('');
    this.apply();
  }
}
