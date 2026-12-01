import {
  Component,
  computed,
  HostListener,
  inject,
  Signal,
  viewChild
} from '@angular/core';
import { NgClass } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params } from '@angular/router';

import { apiSettings } from '../environments/apisettings';
import { DownloadRequest } from './_models';
import { APIService, ClickService } from './_services';
import { HeaderComponent } from './header';
import { FiltersComponent } from './filters';
import { ListingComponent } from './listing';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  imports: [FiltersComponent, HeaderComponent, ListingComponent, NgClass]
})
export class AppComponent {
  title = 'Clio UI';
  private readonly api = inject(APIService);
  private readonly clickService = inject(ClickService);
  private readonly route = inject(ActivatedRoute);
  public apiSettings = apiSettings;

  readonly listing = viewChild.required<ListingComponent>('listing');
  readonly filters = viewChild.required<FiltersComponent>('filters');

  readonly isLoading = this.api.isLoading;

  /**
   * documentClick
   * - global document click handler
   * - push the clicked element to the clickService
   * - (picked up by the click-aware directive)
   **/
  @HostListener('document:click', ['$event'])
  public documentClick(event: { target: HTMLElement }): boolean | void {
    this.clickService.documentClickedTarget.next(event.target);
  }

  public downloadDataset(id: string): void {
    const downloadRequest = this.filters().getDataServerDataRequest();
    downloadRequest.filters['datasetId'] = [id];

    this.api.getDownload({
      ...downloadRequest,
      pagination: { offset: 0, limit: 100000 }
    } as unknown as DownloadRequest);
  }

  public downloadAll(): void {
    const downloadRequest = this.filters().getDataServerDataRequest();

    this.api.getDownload({
      ...downloadRequest,
      pagination: { offset: 0, limit: 100000 }
    } as unknown as DownloadRequest);
  }

  private readonly queryParamsSignal = toSignal<Params, Params>(
    this.route.queryParams,
    { initialValue: {} as Params }
  );

  public readonly canLoadPrevPageSignal: Signal<boolean> = computed(() => {
    const params = this.queryParamsSignal();
    const offset = Number(params['offset'] ?? 0);
    return offset > 0;
  });

  public readonly paginationText: Signal<string> = computed(() => {
    const params = this.queryParamsSignal();
    const offset = Number(params['offset'] ?? 0);
    const limit = Number(params['limit'] ?? 25);
    const itemCount = this.listing().clioInfo()?.list?.length ?? 0;

    if (itemCount === 0) {
      return '0 - 0';
    }

    const startBound = offset + 1;
    const maxBound = offset + Math.min(limit, itemCount);
    return `${startBound} - ${maxBound}`;
  });

  public readonly canLoadNextPageSignal = computed(() => {
    return !!this.filters().hasMoreAvailable();
  });

  public loadPrevPage(): void {
    this.filters().dropPage();
  }

  public loadNextPage(): void {
    this.filters().bumpPage();
  }
}
