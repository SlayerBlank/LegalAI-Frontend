import {
  AfterViewInit,
  Directive,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  inject,
} from '@angular/core';
@Directive({ selector: '[managementDialog]', standalone: true })
export class ManagementDialogDirective implements AfterViewInit, OnDestroy {
  @Input() managementDialogModal = false;
  private readonly inertElements = new Map<HTMLElement, boolean>();
  private previousOverflow = '';
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly previous = document.activeElement as HTMLElement | null;
  private elements() {
    return Array.from(
      this.element.nativeElement.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
      ),
    );
  }
  ngAfterViewInit() {
    if (this.managementDialogModal) {
      this.previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      let current: HTMLElement = this.element.nativeElement;
      while (current.parentElement && current !== document.body) {
        for (const sibling of Array.from(current.parentElement.children)) {
          if (sibling instanceof HTMLElement && sibling !== current) {
            this.inertElements.set(sibling, sibling.hasAttribute('inert'));
            sibling.setAttribute('inert', '');
          }
        }
        current = current.parentElement;
      }
      this.element.nativeElement.tabIndex = -1;
    }
    this.elements()[0]?.focus();
  }
  ngOnDestroy() {
    if (this.managementDialogModal) {
      for (const [element, wasInert] of this.inertElements) {
        if (!wasInert) element.removeAttribute('inert');
      }
      document.body.style.overflow = this.previousOverflow;
    }
    if (this.previous?.isConnected) this.previous.focus();
  }
  @HostListener('keydown', ['$event']) onKey(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const items = this.elements();
    if (!items.length) {
      event.preventDefault();
      this.element.nativeElement.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }
}
