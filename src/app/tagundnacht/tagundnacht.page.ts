import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { UserstateService } from '../userstate.service';
import { TueroeffnerService } from '../tueroeffner.service';
import { MatAccordion } from '@angular/material/expansion';
import { Router } from '@angular/router';
import { ChurchapiService } from '../connectors/churchapi.service';

import {  AfterViewChecked } from '@angular/core';
import { Network } from '@capacitor/network';
import { interval } from 'rxjs';
import { ViewDidEnter, ViewDidLeave } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { debugLog } from '../debug';


@Component({
  selector: 'app-tagundnacht',
  templateUrl: './tagundnacht.page.html',
  styleUrls: ['./tagundnacht.page.scss'],
  encapsulation: ViewEncapsulation.None
})
export class TagundnachtPage implements ViewDidEnter, ViewDidLeave{
  private refreshSub?: Subscription;
  items:any[];
  WeekTopics:any;
  PersecutedTopic:any;
  @ViewChild(MatAccordion) accordion: MatAccordion;
  constructor(
    public userState:UserstateService,
    public tueroeffner:TueroeffnerService,
    private router: Router,
    private churchtools:ChurchapiService,
    private translate:TranslateService
  ) {
    this.WeekTopics = this.translate.instant('TUN.LOADING_TOPICS');
    this.PersecutedTopic = this.translate.instant('TUN.PERSECUTED_DEFAULT');
    this.items= [];
    /*
      this.churchtools.getGebetsschichten(5).then((result)=>{
        debugLog(JSON.stringify(result.data));
        this.items = JSON.parse(result.data);
        })
      this.churchtools.getTopicWeek().then((result)=>{
        this.WeekTopics = result.data;
      })
      this.churchtools.getTopicPersecuted().then((result)=>{
        this.PersecutedTopic = result.data;
      })
      */
  }

  ionViewDidEnter(){
    if(this.userState.isOnline){
      this.accordion.closeAll();
    }
    this.loadData();
    // Nur ein Intervall gleichzeitig – sonst stapeln sich bei jedem Betreten der Seite weitere Timer
    this.refreshSub?.unsubscribe();
    this.refreshSub = interval(60000).subscribe(()=>{
      if(this.userState.isOnline){
        this.accordion.closeAll();
      }
      this.loadData();
    });
  }

  ionViewDidLeave(){
    this.refreshSub?.unsubscribe();
    this.refreshSub = undefined;
  }

  async doRefresh(event) {
    if (await this.userState.refreshOfflineAbbrechen(event)) {
      return;
    }
    try {
      await this.loadData();
    } finally {
      event?.target?.complete();
    }
  }

  private async loadData(){
    if(!this.userState.isOnline){
      return;
    }
    const logError = (e: any) => debugLog('TagUndNacht laden fehlgeschlagen', e);
    await Promise.all([
      this.churchtools.getGebetsschichten(5,null,'').then((result)=>{
        // CapacitorHttp liefert je nach Content-Type schon ein Objekt oder noch einen String
        this.items = typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
      }).catch(logError),
      this.churchtools.getTopicWeek().then((result)=>{
        this.WeekTopics = result;
      }).catch(logError),
      this.churchtools.getTopicPersecuted().then((result)=>{
        this.PersecutedTopic = result.data;
      }).catch(logError)
    ]);
  }

  

  meineSchichtenActivated(){
    this.router.navigate(["/tabs/itemslide"]);
    //this.close();
  }
  GebetskalenderActivated(){
    this.router.navigate(["/tabs/tun-gebetscal"]);
    //this.close();
  }
  freieSchichtenActivated(){
    this.router.navigate(["/tabs/tun-takewatches"]);
    //this.close();
  }
  GebetskalenderHNActivated(){
    this.router.navigate(["/tabs/tun-gebetscalHN"]);
    //this.close();
  }


}
