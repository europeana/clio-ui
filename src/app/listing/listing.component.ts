import {
  DatePipe,
  KeyValuePipe,
  NgClass,
  NgStyle,
  NgTemplateOutlet
} from '@angular/common';
import { Component, effect, inject, input, output } from '@angular/core';

import {
  DATE_CONCISE_FMT,
  DATE_DEFAULT_FMT
} from '../_data/static/date-formats';
import { ClickAwareDirective } from '../_directives';
import { CheckGroup, ClioCheck, ClioInfo } from '../_models';
import { APIService } from '../_services';
import { RenameFilterPipe } from '../_translate';

@Component({
  selector: 'app-listing',
  templateUrl: './listing.component.html',
  styleUrls: ['./listing.component.scss'],
  imports: [
    ClickAwareDirective,
    DatePipe,
    KeyValuePipe,
    NgClass,
    NgStyle,
    NgTemplateOutlet,
    RenameFilterPipe
  ]
})
export class ListingComponent {
  public readonly DATE_CONCISE_FMT = DATE_CONCISE_FMT;
  public readonly DATE_DEFAULT_FMT = DATE_DEFAULT_FMT;
  private readonly apiService = inject(APIService);

  graphMode = false;
  fetchedDatasetIds = new Set<string>();

  requestDownloadAll = output<void>();
  requestDownloadDataset = output<string>();

  readonly isDownloading = this.apiService.isDownloading;

  readonly titleMarkup = input<Array<{ label: string; fn?: () => void }>>([]);

  readonly clioInfo = input.required<ClioInfo>();

  constructor() {
    effect(() => {
      this.clioInfo();
      this.fetchedDatasetIds.clear();
    });
  }

  clickOutside(): void {
    const datasetChecks = this.clioInfo().datasetChecks;
    if (!datasetChecks) {
      return;
    }
    Object.values(datasetChecks).forEach((group) => {
      group.opened = false;
    });
  }

  cancelGraphMode(): void {
    this.graphMode = false;
  }

  toggleGraphMode(): void {
    this.graphMode = !this.graphMode;
  }

  getClioClass(score: number): string {
    const rounded = score === 100 ? 4 : Math.floor(score / 20);
    return `clio-state-${rounded}`;
  }

  toggleGroupOpenStatus(groupKey: string, groupValue: CheckGroup): void {
    if (groupValue.opened) {
      groupValue.opened = false;
      return;
    }

    groupValue.opened = true;
    const parentRow = groupValue.list[0];
    const needsFetch =
      groupValue.list.length === 1 && String(parentRow.id) === String(groupKey);

    if (!needsFetch) {
      return;
    }

    this.apiService
      .getDatasetRuns(
        groupKey,
        parentRow.datasetName,
        parentRow.provider,
        parentRow.dataProvider
      )
      .subscribe({
        next: (realRuns: Array<ClioCheck>) => {
          this.fetchedDatasetIds.add(groupKey);
          if (realRuns?.length) {
            realRuns.forEach((run) => {
              run.datasetSize ??= parentRow.datasetSize;
              run.datasetLastIndex ??= parentRow.datasetLastIndex;
            });
            groupValue.list = realRuns;
          }
        },
        error: (err: unknown) => {
          console.error(
            `Failed to resolve sub-runs for dataset: ${groupKey}`,
            err
          );
        }
      });
  }
}
