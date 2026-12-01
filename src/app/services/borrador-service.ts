import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { API_BASE_URL } from '../core/http/api.config';
import { DraftFilterResponse, DraftResponse } from '../models/response/draft-response';
import { DraftRequest } from '../models/request/draft-request';

@Injectable({ providedIn: 'root' })
export class BorradorService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/drafts`;

  list() {
    return this.http.get<DraftResponse[]>(this.url);
  }

  filter(caseId: number, status: string, updatedFrom: string, updatedTo: string) {
    return this.filterRecords(caseId, status, updatedFrom, updatedTo).pipe(
      map((drafts) => new Set(drafts.map(({ draftId }) => draftId))),
    );
  }

  filterRecords(
    caseId: number | null,
    status: string | null,
    updatedFrom: string,
    updatedTo: string,
  ) {
    let params = new HttpParams();
    if (caseId !== null) params = params.set('caseId', caseId);
    if (status) params = params.set('status', status);
    if (updatedFrom) params = params.set('updatedFrom', updatedFrom);
    if (updatedTo) params = params.set('updatedTo', updatedTo);
    return this.http.get<DraftFilterResponse[]>(`${this.url}/filter`, { params });
  }

  get(id: number) {
    return this.http.get<DraftResponse>(`${this.url}/${id}`);
  }

  create(request: DraftRequest | (Omit<DraftRequest, 'content'> & { draftType: string })) {
    return this.http.post<DraftResponse>(this.url, request);
  }

  update(id: number, request: DraftRequest) {
    return this.http.put<DraftResponse>(`${this.url}/${id}`, request);
  }

  remove(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
