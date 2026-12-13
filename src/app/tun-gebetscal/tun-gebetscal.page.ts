import { UserstateService } from '../userstate.service';
import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit, ViewEncapsulation } from '@angular/core';
import { LoadingController } from '@ionic/angular';
import { Platform } from '@ionic/angular';
import { Router } from '@angular/router';

import { DomSanitizer } from "@angular/platform-browser";
import { environment } from 'src/environments/environment';
import { debugLog } from '../debug';

@Component({
  selector: 'app-tun-gebetscal',
  templateUrl: './tun-gebetscal.page.html',
  styleUrls: ['./tun-gebetscal.page.scss'],
  encapsulation: ViewEncapsulation.None
})
export class TunGebetscalPage implements OnInit {

  loading;
  iframeLink;
  browser: any = {
    secUrl: '' // Security link
  };

  constructor(
    private platform: Platform,
    public loadingController: LoadingController,
    private router: Router,
    private sanitizer: DomSanitizer,
    private translate: TranslateService,
    public userState: UserstateService
  ) {  }

  ngOnInit() {
      this.showLoader();
      this.iframeLink = environment.gebetskalenderurl;
      this.browser.secUrl=this.sanitizer.bypassSecurityTrustResourceUrl(this.iframeLink);
//      this.browser.secUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.iframeLink+"&reload=" + (new Date()).getTime() + Math.floor(Math.random() * 1000000) );
  }

  // This will show the loader
  showLoader() {
    this.loading = this.loadingController.create({
      message: this.translate.instant('TUN.CAL_LOADING'),
      duration: 3000
    }).then((res) => {
      res.present();
    });
  }


// Hide the loader if already created otherwise return error
hideLoader() {
  this.loadingController.dismiss().then((res) => {
    debugLog('Loading dismissed!', res);
  }).catch((error) => {
    debugLog('error', error);
  });

  }

  BackActivated() {
    this.router.navigate(["/tabs/tagundnacht"]);
  }

  async doRefresh(event) {
    if (await this.userState.refreshOfflineAbbrechen(event)) {
      return;
    }
    if (event) {
      //this.refresher = (new Date()).getTime() + Math.floor(Math.random() * 1000000);
      this.browser.secUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.iframeLink+"?reload=" + (new Date()).getTime() + Math.floor(Math.random() * 1000000) );
      event.target.complete();
    }
     
  }

}
