import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit, ViewEncapsulation } from '@angular/core';
import { UserstateService } from '../userstate.service';
import { ChurchapiService } from '../connectors/churchapi.service';
//popover
import {PopoverController} from '@ionic/angular';
import { debugLog } from '../debug';


@Component({
  selector: 'app-tun-takeover',
  templateUrl: './tun-takeover.page.html',
  styleUrls: ['./tun-takeover.page.scss'],
  encapsulation: ViewEncapsulation.None
})
export class TunTakeoverPage implements OnInit {

  constructor(
    private popover:PopoverController,
    public userState:UserstateService,
    private churchtools:ChurchapiService,
    private translate:TranslateService) { }
  typ;
  sessID;

  ngOnInit() {
  }

  ClosePopover()
    {
      this.popover.dismiss("abort");
    }
  
  EnterNewPerson()
   {
      
     debugLog("neue Person eintragen: ("+this.userState.personid+": "+this.userState.shortusername+")  mit Typ:"+this.typ+" auf Session ID "+this.sessID);
     if(this.typ==undefined) {
        alert(this.translate.instant('TUN.NEED_FORM'));
     } else {
        let ret=this.churchtools.takeSession(this.sessID,this.userState.shortusername,this.typ);
        debugLog("uebernommen. Ret="+JSON.stringify(ret));
        this.popover.dismiss("success");
     }
   }

}
