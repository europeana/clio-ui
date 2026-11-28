import { Component, model, ModelSignal, signal } from '@angular/core';
import { CheckDataRequest, ClioInfo } from '../_models';

@Component({
  selector: 'app-filters',
  template: ''
})
export class MockFiltersComponent {
  titleMarkup = signal<Array<{ label: string; fn?: () => void }>>([]);

  modelClioInfo: ModelSignal<ClioInfo> = model({
    datasetChecks: {},
    list: [],
    listLength: -1,
    listAverageScore: -1,
    filterOps: {}
  } as ClioInfo);

  getDataServerDataRequest(): CheckDataRequest {
    return {
      filters: {}
    } as unknown as CheckDataRequest;
  }
}
