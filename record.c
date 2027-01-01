#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include "lolz_lz.c"
static lolz_ctx ctx;
static lolz_dec_state st;
static lolz_templates tpl;
#define OK(x) do{if(!(x)){fprintf(stderr,"%d %s\n",__LINE__,ctx.err);return 2;}}while(0)
static loly_status_t emit(void *f,const loly_u8 *b,size_t n){
 return fwrite(b,1,n,stdout)==n ? LOLY_OK : LOLY_ERR_FILE;
}
int main(void){
 uint8_t header[9];uint32_t nh,n;lolz_params p;char msg[512]={0};
 OK(_setmode(_fileno(stdin),_O_BINARY)!=-1 && _setmode(_fileno(stdout),_O_BINARY)!=-1);
 OK(fread(header,1,9,stdin)==9);lolz_parse_settings(header,&p);
 OK(lolz_settings_validate(&p,msg)&&p.mtt==1&&!p.ldmf&&lolz_block_size(&p)==67108864);
 OK(fread(&nh,4,1,stdin)&&nh>=4&&nh<=4194304);
 uint8_t *h=malloc(nh);OK(h&&fread(h,1,nh,stdin)==nh);
 OK(fread(&n,4,1,stdin)&&n<=83886080);
 uint8_t *b=malloc(n);OK(b&&fread(b,1,n,stdin)==n&&fgetc(stdin)==EOF);
 lolz_err_init(&ctx);lolz_out_init(&ctx,emit,stdout,0,67108864,NULL,NULL);
 OK(lolz_templates_build(&tpl,&ctx)&&lolz_state_init(&st,&p,&tpl,&ctx));
 OK(lolz_state_start_hdr(&st,h,nh,&ctx)&&lolz_decode_block(&st,b,n,67108864,&ctx)&&lolz_out_flush(&ctx));
 return fflush(stdout)!=0;
}
