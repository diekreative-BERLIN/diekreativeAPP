import { UserstateService } from '../userstate.service';
import { Component, ViewEncapsulation } from '@angular/core';
import { NavController } from "@ionic/angular";
import { Router } from '@angular/router';
import { ChurchapiService } from '../connectors/churchapi.service';

import {IonItemSliding} from '@ionic/angular'

//modal popover
import { PopoverController } from '@ionic/angular';
import { TunTakeoverPage } from '../tun-takeover/tun-takeover.page';
import { debugLog } from '../debug';

@Component({
  selector: 'app-tun-takewatches',
  templateUrl: './tun-takewatches.page.html',
  styleUrls: ['./tun-takewatches.page.scss'],
  encapsulation: ViewEncapsulation.None
})
export class TunTakewatchesPage {
  items:any;
  constructor(
    public navCtrl: NavController,
    private churchtools:ChurchapiService,
    private router: Router,
    private popover:PopoverController,
    public userState: UserstateService
  ) {  }

  ionViewWillEnter(){
    this.churchtools.getFreieSchichten().then((result)=>{
      this.items = result.data;
    });
  }

  removeItem(item){
    for(let i = 0; i < this.items.length; i++) {
      if(this.items[i] == item){       
        this.items.splice(i, 1);
      }
    }
  }

  takeItem(item,sessID){
    debugLog('uebernimm Schicht mit ID='+sessID);
    this.popover.create({component:TunTakeoverPage,
          componentProps: {
            sessID: sessID
          },
          cssClass: 'modal_tun_confirm',
          backdropDismiss:false,
          showBackdrop:false}).then((popoverElement)=>{
            popoverElement.onDidDismiss().then((ret)=>{
              debugLog(JSON.parse(JSON.stringify(ret)).data );
              if(JSON.parse( JSON.stringify(ret) ).data == "success" ) {
                debugLog("Session getauscht -> entfernte Listeneintrag");
                this.removeItem(item);
              }
            });
            popoverElement.present();
          })
  }

  //slide with click
  toggle(item: IonItemSliding) {
    if (item['el'].classList.contains('item-sliding-active-slide') || item['el'].classList.contains('item-sliding-active-options-end'))
      item.close();
    else
      item.open('end');
  }

  async doRefresh(event) {
    if (await this.userState.refreshOfflineAbbrechen(event)) {
      return;
    }
    if (event) {
      debugLog('re-read freie Schichten');
      
      this.churchtools.getFreieSchichten().then((result)=>{
        this.items = JSON.parse(result.data);
      });

      event.target.complete();
    }
  }
  
  BackActivated() {
    this.router.navigate(["/tabs/tagundnacht"]);
  }

}
