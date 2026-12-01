import { CUSTOM_ELEMENTS_SCHEMA, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Params } from '@angular/router';
import { By } from '@angular/platform-browser';
import { BehaviorSubject } from 'rxjs';

import {
  MockAPIService,
  MockAPIServiceErrors,
  MockFiltersComponent
} from './_mocked';
import { APIService, ClickService } from './_services';

import { AppComponent } from './app.component';
import { FiltersComponent } from './filters';

describe('AppComponent', () => {
  let clicks: ClickService;
  let app: AppComponent;
  let fixture: ComponentFixture<AppComponent>;
  let api: APIService;
  let mockQueryParams$: BehaviorSubject<Params>;

  let mockFilters: {
    hasMoreAvailable: WritableSignal<boolean>;
    titleMarkup: WritableSignal<Array<{ label: string; fn?: () => void }>>;
    getDataServerDataRequest: jest.Mock;
    dropPage: jest.Mock;
    bumpPage: jest.Mock;
  };

  let mockListing: {
    clioInfo: WritableSignal<Record<string, unknown>>;
  };

  const configureTestbed = (errorMode = false): void => {
    mockQueryParams$ = new BehaviorSubject<Params>({ offset: 0, limit: 25 });

    TestBed.configureTestingModule({
      imports: [AppComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        {
          provide: APIService,
          useClass: errorMode ? MockAPIServiceErrors : MockAPIService
        },
        { provide: ActivatedRoute, useValue: { queryParams: mockQueryParams$ } }
      ]
    })
      .overrideComponent(AppComponent, {
        remove: { imports: [FiltersComponent] },
        add: { imports: [MockFiltersComponent] }
      })
      .compileComponents();

    api = TestBed.inject(APIService);
    clicks = TestBed.inject(ClickService);
  };

  describe('Normal Operations', () => {
    beforeEach((): void => {
      configureTestbed();
      fixture = TestBed.createComponent(AppComponent);
      app = fixture.componentInstance;

      mockFilters = {
        hasMoreAvailable: signal(false),
        titleMarkup: signal([]),
        getDataServerDataRequest: jest.fn().mockReturnValue({ filters: {} }),
        dropPage: jest.fn(),
        bumpPage: jest.fn()
      };

      mockListing = {
        clioInfo: signal({ datasetChecks: {} })
      };

      Object.defineProperty(app, 'filters', {
        value: signal(mockFilters),
        writable: true,
        configurable: true
      });

      Object.defineProperty(app, 'listing', {
        value: signal(mockListing),
        writable: true,
        configurable: true
      });

      fixture.detectChanges();
    });

    it('should create', () => {
      expect(app).toBeTruthy();
    });

    it('should listen for document clicks', () => {
      const spyNext = jest
        .spyOn(clicks.documentClickedTarget, 'next')
        .mockImplementation();
      const el = fixture.debugElement.query(By.css('*'));

      el.nativeElement.click();
      expect(clicks.documentClickedTarget.next).toHaveBeenCalled();

      app.documentClick({
        target: {
          nativeElement: { contains: () => false }
        } as unknown as HTMLElement
      });
      expect(spyNext).toHaveBeenCalledTimes(2);
    });

    it('should download datasets with datasetId filter', () => {
      jest.spyOn(api, 'getDownload');

      app.downloadDataset('x');

      expect(mockFilters.getDataServerDataRequest).toHaveBeenCalled();
      expect(api.getDownload).toHaveBeenCalledWith({
        filters: { datasetId: ['x'] },
        pagination: { offset: 0, limit: 100000 }
      });
    });

    it('should download all', () => {
      jest.spyOn(api, 'getDownload');

      app.downloadAll();

      expect(mockFilters.getDataServerDataRequest).toHaveBeenCalled();
      expect(api.getDownload).toHaveBeenCalledWith({
        filters: {},
        pagination: { offset: 0, limit: 100000 }
      });
    });

    it('should drop the page configuration and let route sync handle loading', () => {
      app.loadPrevPage();
      expect(mockFilters.dropPage).toHaveBeenCalledTimes(1);
    });

    it('should bump the page configuration and let route sync handle loading', () => {
      app.loadNextPage();
      expect(mockFilters.bumpPage).toHaveBeenCalledTimes(1);
    });

    it('should react to the page params (datasetName)', () => {
      jest.spyOn(app.filters(), 'dropPage').mockImplementation(() => undefined);
      mockQueryParams$.next({ datasetName: 'my_dataset' });
      fixture.detectChanges();

      expect(app.canLoadPrevPageSignal()).toBeFalsy();
    });

    it('should determine if can load prev page based on URL route query state', () => {
      expect(app.canLoadPrevPageSignal()).toBeFalsy();

      mockQueryParams$.next({ offset: 50, limit: 10 });
      fixture.detectChanges();
      expect(app.canLoadPrevPageSignal()).toBeTruthy();

      mockQueryParams$.next({ offset: 0, limit: 100 });
      fixture.detectChanges();
      expect(app.canLoadPrevPageSignal()).toBeFalsy();
    });

    it('should compute the correct visual page string text via the reactive query params stream', () => {
      const checkPagination = (
        count: number,
        params?: { offset: number; limit: number }
      ): string => {
        mockListing.clioInfo.set({
          ...mockListing.clioInfo(),
          list: Array(count).fill({ id: 1 })
        });
        if (params) {
          mockQueryParams$.next(params);
        }
        fixture.detectChanges();
        return app.paginationText();
      };
      expect(checkPagination(0, { offset: 0, limit: 25 })).toBe('0 - 0');
      expect(checkPagination(25, { offset: 0, limit: 25 })).toBe('1 - 25');
      expect(checkPagination(12)).toBe('1 - 12');
      expect(checkPagination(10, { offset: 50, limit: 10 })).toBe('51 - 60');
    });
  });
});
