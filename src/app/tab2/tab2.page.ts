import { Component, OnDestroy } from '@angular/core';
import { Platform } from '@ionic/angular';
import { Router } from '@angular/router';
import { DefaultSystemBrowserOptions, InAppBrowser } from '@capacitor/inappbrowser';
import { Subscription } from 'rxjs';
import { Campus, CampusService } from '../campus.service';

@Component({
  selector: 'app-tab2',
  templateUrl: 'tab2.page.html',
  styleUrls: ['tab2.page.scss']
})
export class Tab2Page implements OnDestroy {

  /** Standorte, deren Gottesdienst angezeigt wird: der gewählte – bei "Alle Standorte" alle. */
  campusse: Campus[] = [];
  /** true bei "Alle Standorte": dann steht der Standortname in der Überschrift */
  alleStandorte = true;

  private abo: Subscription;

  constructor(
    private platform: Platform,
    private router: Router,
    private campusService: CampusService
  ) {
    this.abo = this.campusService.aktiverCampusId.subscribe((id) => {
      this.alleStandorte = id == null;
      this.campusse = this.campusService.anfahrtCampusse(id);
    });
  }

  ngOnDestroy() {
    this.abo?.unsubscribe();
  }

  openWebsite(url){
    this.platform.ready().then(() => {
      InAppBrowser.openInSystemBrowser({url, options:DefaultSystemBrowserOptions});
    });
  }

  TermineActivated() {
    this.router.navigate(["/tabs/termine"]);
    //this.close();
  }

}
