import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { API_BASE_URL } from '../core/http/api.config';
import { SummaryFilterResponse, SummaryResponse } from '../models/response/summary-response';
import { SummaryRequest } from '../models/request/summary-request';

@Injectable({ providedIn: 'root' })
export class ResumenService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/summaries`;

  list() {
    return this.http.get<SummaryResponse[]>(this.url);
  }

  filter(caseId: number, summaryType: string, createdFrom: string, createdTo: string) {
    return this.filterRecords(caseId, summaryType, createdFrom, createdTo).pipe(
      map((summaries) => new Set(summaries.map(({ summaryId }) => summaryId))),
    );
  }

  /** GET /api/summaries/filter: el backend exige expediente, tipo y ambas fechas. */
  filterRecords(caseId: number, summaryType: string, createdFrom: string, createdTo: string) {
    return this.http.get<SummaryFilterResponse[]>(`${this.url}/filter`, {
      params: { caseId, summaryType, createdFrom, createdTo },
    });
  }

  get(id: number) {
    return this.http.get<SummaryResponse>(`${this.url}/${id}`);
  }

  create(request: SummaryRequest | Omit<SummaryRequest, 'content'>) {
    return this.http.post<SummaryResponse>(this.url, request);
  }

  update(id: number, request: SummaryRequest) {
    return this.http.put<SummaryResponse>(`${this.url}/${id}`, request);
  }

  remove(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
