import { Component, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { MatAccordion } from '@angular/material/expansion';
import { Router } from '@angular/router';

import { DomSanitizer } from "@angular/platform-browser";

import { Platform } from '@ionic/angular';
import { DefaultSystemBrowserOptions, InAppBrowser } from '@capacitor/inappbrowser';

import { EventsService } from '../connectors/events.service';
import { debugLog } from '../debug';

@Component({
  selector: 'app-ministryteam',
  templateUrl: './ministryteam.page.html',
  styleUrls: ['./ministryteam.page.scss'],
  encapsulation: ViewEncapsulation.None
})
export class MinistryteamPage implements OnInit {
  loading;
  MVideo;
  MScript;


  isInit=false;

  constructor(
    private router: Router,
    private sanitizer: DomSanitizer,
    private platform: Platform,
    private events:EventsService
  ) {

  }

  ngOnInit(){
    //links coming from diekreative.org/addons/dkEventsHelper/index.php
      this.events.getEventLinks().then((result)=>{
        this.MVideo = (result.data).mvideo;
        this.MScript = (result.data).mscript;
        /*
        debugLog('Ministry Video =');
        debugLog(this.MVideo);
        debugLog('Ministry Script =');
        debugLog(this.MScript);
        */
      });
  }    


  openWebsite(url){
    this.platform.ready().then(async () => {
      InAppBrowser.openInSystemBrowser({url, options:DefaultSystemBrowserOptions});
    });
  }
  showMinistryVideo(){
    this.openWebsite(this.MVideo);
  }
  
  openSkript(){
    this.platform.ready().then(async () => {
        debugLog('open pdf: ',this.MScript);
        await InAppBrowser.openInSystemBrowser({url:this.MScript,options:DefaultSystemBrowserOptions});
    });
  }

}
