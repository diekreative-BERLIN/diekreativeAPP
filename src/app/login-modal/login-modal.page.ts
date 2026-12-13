import { TranslateService } from '@ngx-translate/core';
import { Component, OnInit, ViewEncapsulation } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { ChurchapiService } from '../connectors/churchapi.service'
import { UserstateService } from '../userstate.service';
import { debugLog } from '../debug';

@Component({
  selector: 'app-login-modal',
  templateUrl: './login-modal.page.html',
  styleUrls: ['./login-modal.page.scss'],
  encapsulation: ViewEncapsulation.None
})
export class LoginModalPage implements OnInit {

  constructor(
    public modalController:ModalController,
    public churchapiService:ChurchapiService,
    private userService: UserstateService,
    private translate: TranslateService
  ) { }
  username;
  password;

  ngOnInit() {
  }

  dismiss() {
    // using the injected ModalController this page
    // can "dismiss" itself and optionally pass back data
    this.modalController.dismiss({
      'dismissed': true
    });
  }

  login(){
    debugLog('  in login-modal.page > login()')
    this.churchapiService.login(this.username,this.password).then((res)=>{
      debugLog("Ergebnis: "+JSON.stringify(res));
      debugLog("login status: "+  JSON.stringify(res.status)) ;
      if (JSON.stringify(res.status) == "200") {
        this.userService.userLoginSuccessful(JSON.stringify(res.data.data.personId),this.username,this.password);
        this.dismiss();
      } else {
        alert(this.translate.instant('LOGIN.INVALID'))
      }
    }).catch((err)=>{
      debugLog("error here: "+JSON.stringify(err));
      alert(this.translate.instant('LOGIN.INVALID'))
    })
  }
}


