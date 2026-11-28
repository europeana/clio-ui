import {
  DatePipe,
  KeyValuePipe,
  NgClass,
  NgStyle,
  NgTemplateOutlet
} from '@angular/common';
import {
  Component,
  effect,
  inject,
  input,
  output,
  signal
} from '@angular/core';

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

  graphMode = signal(false);

  //fetchedDatasetIds = new Set<string>();

  requestDownloadAll = output<void>();
  requestDownloadDataset = output<string>();

  readonly isDownloading = this.apiService.isDownloading;
  readonly titleMarkup = input<Array<{ label: string; fn?: () => void }>>([]);
  readonly clioInfo = input.required<ClioInfo>();

  openedGroupIds = signal<Set<string>>(new Set());
  fetchedRunsByDatasetId = signal<Record<string, Array<ClioCheck>>>({});

  constructor() {
    effect(() => {
      this.clioInfo();
      this.openedGroupIds.set(new Set());
      this.fetchedRunsByDatasetId.set({});
    });
  }

  clickOutside(): void {
    if (this.openedGroupIds().size > 0) {
      this.openedGroupIds.set(new Set());
    }
  }

  cancelGraphMode(): void {
    this.graphMode.set(false);
  }

  toggleGraphMode(): void {
    this.graphMode.update((v) => !v);
  }

  getClioClass(score: number): string {
    const rounded = score === 100 ? 4 : Math.floor(score / 20);
    return `clio-state-${rounded}`;
  }

  toggleGroupOpenStatus(groupKey: string, groupValue: CheckGroup): void {
    const currentlyOpen = this.openedGroupIds().has(groupKey);

    if (currentlyOpen) {
      this.openedGroupIds.update((prev) => {
        const next = new Set(prev);
        next.delete(groupKey);
        return next;
      });
      return;
    }

    this.openedGroupIds.update((prev) => new Set(prev).add(groupKey));

    const parentRow = groupValue.list[0];
    const alreadyFetched = groupKey in this.fetchedRunsByDatasetId();
    const needsFetch =
      !alreadyFetched &&
      groupValue.list.length === 1 &&
      String(parentRow.id) === String(groupKey);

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
          const resolvedRuns = realRuns?.length
            ? realRuns.map((run) => ({
                ...run,
                datasetSize: run.datasetSize ?? parentRow.datasetSize,
                datasetLastIndex:
                  run.datasetLastIndex ?? parentRow.datasetLastIndex
              }))
            : groupValue.list;

          this.fetchedRunsByDatasetId.update((prev) => ({
            ...prev,
            [groupKey]: resolvedRuns
          }));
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
